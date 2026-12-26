import XCTest

/// What the runner can be asked. Points are shares (0...1) of the app's frame, in the app's orientation,
/// which is how flows store them; rectangles are [x, y, width, height] in points.
final class Commands {
  /// Bumped when a command or reply changes shape; the Mac-side client refuses a different one.
  static let protocolVersion = 5
  private(set) var finished = false
  private var app: XCUIApplication?
  private var held: String?
  /// The app's frame when it was last brought to the front.
  private var frame = CGRect.zero
  /// iOS itself: it draws the questions it asks over any app (a permission, a link that opens another app).
  private let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  /// How the app sits on the screen, measured once per command: each measurement asks the app again.
  private var placed: (frame: CGRect, turn: Grey.Turn)?
  /// True while a command runs; failures XCTest records meanwhile (`issues`) fail that command.
  private(set) var running = false
  private(set) var issues: [String] = []

  /// The user wants the app: what is done is done, and the screen is not waited for any longer.
  private let lock = NSLock()
  private var isLeft = false
  private var left: Bool { lock.lock(); defer { lock.unlock() }; return isLeft }
  private func setLeft(_ value: Bool) { lock.lock(); isLeft = value; lock.unlock() }
  func leave() { setLeft(true) }

  /// One recorded XCTest failure: its first line (the rest is a dump of the element tree).
  func record(issue description: String) {
    issues.append(String((description.split(separator: "\n").first ?? "").prefix(400)))
  }

  func handle(_ request: Request) -> [String: Any] {
    let started = Date()
    var result: [String: Any]
    issues = []
    placed = nil
    setLeft(false)
    running = true
    do {
      result = try route(request.path, request.body)
      if !issues.isEmpty { throw Failure(description: "xctest: \(issues.joined(separator: "; "))") }
      result["ok"] = true
    } catch {
      result = ["ok": false, "error": String(describing: error)]
    }
    running = false
    result["ms"] = Int(Date().timeIntervalSince(started) * 1000)
    return result
  }

  private func route(_ path: String, _ body: [String: Any]) throws -> [String: Any] {
    switch path {
    case "/health":
      return ["protocol": Commands.protocolVersion, "pid": ProcessInfo.processInfo.processIdentifier, "app": app?.state == .runningForeground]
    case "/app":
      guard let id = body["bundleId"] as? String else { throw Failure(description: "bundleId required") }
      let launching = body["launch"] as? Bool ?? false
      // `bring: false`: the user has the app, and where they went with it they stay.
      if !launching, body["bring"] as? Bool == false, held != id || app?.state != .runningForeground {
        let app = XCUIApplication(bundleIdentifier: id)
        leaveToCaller(app)
        self.app = app
        held = id
        frame = app.state == .runningForeground ? app.frame : system.frame
        return ["state": state(app.state), "frame": rect(frame)]
      }
      if !launching, let app, held == id, app.state == .runningForeground {
        return ["state": state(app.state), "frame": rect(app.frame)]
      }
      let app = XCUIApplication(bundleIdentifier: id)
      leaveToCaller(app)
      if launching {
        app.launchArguments = body["arguments"] as? [String] ?? []
        app.launchEnvironment = body["environment"] as? [String: String] ?? [:]
        app.launch()
      } else {
        app.activate()
      }
      self.app = app
      held = id
      frame = app.frame
      return ["state": state(app.state), "frame": rect(frame)]
    case "/look":
      // Some apps refuse the tree (agent-device notes kAXErrorIllegalArgument and main-thread timeouts).
      // Then the list is empty and says why; finding falls back to kept pictures.
      let app = try current()
      // An app that is not in front is suspended and answers nothing: asking it for its elements hangs (12-23, after Home).
      guard app.state == .runningForeground else {
        return ["frame": rect(frame), "elements": [], "tree": "unavailable", "treeError": "it is not in front; the next action brings it back"]
      }
      let frame = rect(app.frame)
      // A question from iOS takes every touch until it is answered, so it is what the screen offers now.
      let question = system.alerts.firstMatch
      if question.exists, let asked = try? elements(question, place: inApp(app, question)) {
        return ["frame": frame, "elements": asked, "system": true]
      }
      do {
        return ["frame": frame, "elements": try elements(app)]
      } catch {
        return ["frame": frame, "elements": [], "tree": "unavailable", "treeError": String(describing: error)]
      }
    case "/picture":
      // A grey picture of the screen or of one rectangle of it, at point resolution or shrunk.
      let app = try current()
      var grey = try screen(app)
      if let box = rectangle(body["rect"]) { grey = grey.crop(box) }
      if let side = (body["shortSide"] as? NSNumber)?.intValue { grey = grey.thumbnail(shortSide: side) }
      return ["picture": grey.png().base64EncodedString(), "size": [grey.width, grey.height]]
    case "/orientation":
      // The device's orientation, set first when asked (a flow replays in the orientation it was made in), and how
      // the app actually sits on the screen (`shown`), which need not follow it.
      if let wanted = body["set"] as? String {
        guard let orientation = Commands.orientations.first(where: { $0.value == wanted })?.key else { throw Failure(description: "unknown orientation \(wanted)") }
        XCUIDevice.shared.orientation = orientation
      }
      var reply: [String: Any] = ["orientation": Commands.orientations[XCUIDevice.shared.orientation] ?? "unknown"]
      if let app, app.state == .runningForeground { reply["shown"] = Commands.shown[placement(app)] }
      return reply
    case "/settle":
      let app = try current()
      let options = Settle(body)
      return try settle(app, from: try screen(app).thumbnail(shortSide: Settle.side), since: Date(), options)
    case "/find":
      return try find(try current(), body)
    case "/act":
      return try act(try current(), body)
    case "/quit":
      finished = true
      return [:]
    default:
      throw Failure(description: "unknown path \(path)")
    }
  }

  private func current() throws -> XCUIApplication {
    guard let app else { throw Failure(description: "no app: call /app first") }
    return app
  }

  /// Turns off two things XCTest does around every touch. It waits up to 60 s, up to three times a tap, for the
  /// app's animations to end (12-23, NetNewsWire refreshing); `settle` judges the screen instead. And it answers a
  /// question iOS asks over the app by itself, "Allow" one time and "Don’t Allow" another (12-23); the caller
  /// answers it. XCTest keeps both switches to itself, so an Xcode without them behaves as before.
  private func leaveToCaller(_ app: XCUIApplication) {
    for (setter, key, value) in [("setIdleAnimationWaitEnabled:", "idleAnimationWaitEnabled", false), ("setDoesNotHandleUIInterruptions:", "doesNotHandleUIInterruptions", true)]
    where app.responds(to: NSSelectorFromString(setter)) {
      app.setValue(value, forKey: key)
    }
  }

  // MARK: Acting

  /// Performs one action and reports what the screen did: when it changed (if it did within the reaction
  /// window) and whether it then settled. With `keep`, first keeps a picture of that rectangle.
  /// Any changed point counts as a change: a still Simulator screen pictures identically every time
  /// (12-01: 12 of 12 on three devices), so this needs no threshold and does not depend on screen size.
  /// Typing reports what it went into and what that field read before and after (`typing`).
  private func act(_ app: XCUIApplication, _ body: [String: Any]) throws -> [String: Any] {
    let options = Settle(body, tree: body["do"] as? String != "home")
    let reaction = (body["reaction"] as? NSNumber)?.doubleValue ?? 1
    var result: [String: Any] = [:]
    let before = try screen(app)
    if let box = rectangle(body["keep"]) {
      result["picture"] = before.crop(box).png().base64EncodedString()
    }
    var typing: Typing?
    if body["do"] as? String == "type" {
      typing = textInput(app)
      // Nothing would take the text: XCTest would only record a failure. Say so without acting.
      if typing == nil {
        return ["typing": ["into": "nothing"], "reacted": NSNull(), "settled": true, "rest": "still", "settle": 0, "acting": 0, "waited": 0, "tree": "unchecked"]
      }
    }
    // XCTest waits for the app to go quiet before and after it touches; on a screen that keeps moving the
    // call can return a second after the touch (12-01, Fold War). The touch lies within the call.
    let calling = Date()
    switch body["do"] as? String {
    case "tap":
      coordinate(app, try share(body["point"], "point")).tap()
    case "longPress":
      coordinate(app, try share(body["point"], "point")).press(forDuration: (body["seconds"] as? NSNumber)?.doubleValue ?? 1)
    case "swipe":
      let from = coordinate(app, try share(body["point"], "point")), to = coordinate(app, try share(body["to"], "to"))
      from.press(forDuration: (body["seconds"] as? NSNumber)?.doubleValue ?? 0.05, thenDragTo: to)
    case "type":
      guard let text = body["text"] as? String else { throw Failure(description: "text required") }
      let earlier = issues.count
      app.typeText(text)
      // XCTest types only into a field it can see in the element tree, and records a failure otherwise
      // (12-05: a field inside an element that hides its parts, though the keyboard was up). That is a
      // fact about this typing, reported with it; nothing was typed, so there is nothing to watch for.
      if issues.count > earlier {
        var report = typing!.report(now: nil, before: before, after: before)
        report["failed"] = issues[earlier...].joined(separator: "; ")
        issues.removeSubrange(earlier...)
        return ["typing": report, "reacted": NSNull(), "settled": true, "rest": "still", "settle": 0, "acting": seconds(Date().timeIntervalSince(calling)), "waited": 0, "tree": "unchecked"]
      }
    case "home":
      XCUIDevice.shared.press(.home)
    default:
      throw Failure(description: "do must be tap, longPress, swipe, type or home")
    }
    let acted = Date()
    result["acting"] = seconds(acted.timeIntervalSince(calling))
    let (reacted, settled, after) = try watch(app, before: before, acted: acted, window: reaction, options)
    result["reacted"] = reacted ?? NSNull()
    result.merge(settled) { _, new in new }
    result["waited"] = seconds(Date().timeIntervalSince(acted))
    if let typing { result["typing"] = typing.report(now: textInput(app), before: before, after: after) }
    return result
  }

  /// Watches the screen after an action until it changes and comes to rest, for at most `window` seconds
  /// before a first change. Only a change that stays counts: when the screen comes back exactly as it was
  /// (a button's press highlight, 12-05), that was not the action's effect and watching goes on, so a sheet
  /// another process draws seconds later is still caught (12-03, TalkGenie's photo picker: 1.0–4.9 s after
  /// the tap; 12-05, the bare system photo picker: 1.3–2.5 s). Returns when the lasting change began
  /// (nil when there was none), how the screen settled, and the screen then.
  private func watch(_ app: XCUIApplication, before: Grey, acted: Date, window: Double, _ options: Settle) throws -> (Double?, [String: Any], Grey) {
    var quietSince = acted
    while true {
      var changed: (at: Date, thumb: Grey)?
      while changed == nil, !left, Date().timeIntervalSince(acted) < window {
        let now = try screen(app)
        if now.differs(from: before) { changed = (Date(), now.thumbnail(shortSide: Settle.side)) }
      }
      guard let changed else {
        let settled = try settle(app, from: before.thumbnail(shortSide: Settle.side), since: quietSince, options)
        return (nil, settled, try screen(app))
      }
      let settled = try settle(app, from: changed.thumb, since: changed.at, options)
      let after = try screen(app)
      if after.differs(from: before) { return (seconds(changed.at.timeIntervalSince(acted)), settled, after) }
      if left || Date().timeIntervalSince(acted) >= window { return (nil, settled, after) }
      quietSince = Date()
    }
  }

  // MARK: Typing

  /// Where typed text goes: the listed element with keyboard focus, whose value can be read before and after;
  /// else a keyboard on screen (its field may sit inside an element that hides its parts from the list).
  struct Typing {
    let field: [String: Any]?
    let value: String?
    let keyboard: CGRect?

    /// What the typing did: the field's value before and after, or, when the field is not listed, whether the
    /// screen outside the keyboard ended up different.
    func report(now: Typing?, before: Grey, after: Grey) -> [String: Any] {
      if let field {
        // Focus that moved to another element (a return that goes on to the next field) leaves no value to compare.
        let same = now?.field.map { NSDictionary(dictionary: $0).isEqual(to: field) } ?? false
        return ["into": "field", "field": field, "before": value ?? "", "after": same ? (now?.value ?? "") : NSNull()]
      }
      return ["into": "keyboard", "screenChanged": after.differs(from: before, outside: keyboard)]
    }
  }

  private func textInput(_ app: XCUIApplication) -> Typing? {
    let focused = app.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch
    if focused.exists, let snapshot = try? focused.snapshot() {
      var field: [String: Any] = ["type": name(snapshot.elementType)]
      if !snapshot.identifier.isEmpty { field["id"] = snapshot.identifier }
      if !snapshot.label.isEmpty { field["label"] = snapshot.label }
      let keyboard = app.keyboards.firstMatch
      return Typing(field: field, value: snapshot.value.map { "\($0)" }, keyboard: keyboard.exists ? keyboard.frame : nil)
    }
    let keyboard = app.keyboards.firstMatch
    return keyboard.exists ? Typing(field: nil, value: nil, keyboard: keyboard.frame) : nil
  }

  // MARK: Waiting for the screen

  struct Settle {
    /// Thumbnails are compared at this short side, as the keyframe tool compares recordings.
    static let side = 64
    let quiet: Double
    let timeout: Double
    let threshold: Double
    let tree: Bool

    init(_ body: [String: Any], tree: Bool = true) {
      quiet = (body["quiet"] as? NSNumber)?.doubleValue ?? 0.5
      timeout = (body["timeout"] as? NSNumber)?.doubleValue ?? 10
      threshold = (body["threshold"] as? NSNumber)?.doubleValue ?? 0.002
      self.tree = body["tree"] as? Bool ?? tree
    }
  }

  /// Waits until the screen is at rest, and says how:
  /// - "still": no visible change from the last changed picture for `quiet` seconds, and the element tree
  ///   unchanged for as long. "Visible" is the keyframe tool's measure (mean difference of small grey
  ///   thumbnails), so the runner calls a screen at rest exactly when the recording's still picker would.
  /// - "moving": the element tree (roles, names, values and frames) unchanged for twice `quiet` while the
  ///   picture keeps changing. Moving to another screen changes the tree; looping decoration does not.
  /// Some apps refuse the tree; the runner then goes by pictures alone and says so. Gives up at `timeout`.
  private func settle(_ app: XCUIApplication, from start: Grey, since: Date, _ options: Settle) throws -> [String: Any] {
    let started = Date()
    var reference = start, lastChange = since, frames = 0, changes = 0
    var tree: String? = options.tree && !left ? try? digest(app) : nil
    let treeKnown = tree != nil
    var lastTreeChange = since
    func reply(_ settled: Bool, _ how: String) -> [String: Any] {
      ["settled": settled, "rest": how, "settle": seconds(Date().timeIntervalSince(started)), "frames": frames, "changes": changes,
       "tree": options.tree ? (treeKnown ? "read" : "unavailable") : "unchecked"]
    }
    while true {
      if left { return reply(false, "unsettled") }
      let now = Date()
      let still = now.timeIntervalSince(lastChange) >= options.quiet
      let treeStill = now.timeIntervalSince(lastTreeChange)
      if treeKnown {
        if still && treeStill >= options.quiet { return reply(true, "still") }
        if treeStill >= 2 * options.quiet { return reply(true, "moving") }
      } else if still {
        return reply(true, "still")
      }
      if now.timeIntervalSince(started) >= options.timeout { return reply(false, "unsettled") }
      let thumb = try screen(app).thumbnail(shortSide: Settle.side)
      frames += 1
      if thumb.distance(to: reference) > options.threshold {
        reference = thumb
        lastChange = Date()
        changes += 1
      }
      if treeKnown {
        // A tree that cannot be read this time counts as changing, never as still.
        let next = try? digest(app)
        if next == nil || next != tree {
          tree = next ?? tree
          lastTreeChange = Date()
        }
      }
    }
  }

  // MARK: Finding a kept picture again

  /// The best places for a kept picture on the screen now, compared by edges so pressed, dark or
  /// recoloured versions of the same shape still match. The Mac-side client decides if the best is clear.
  private func find(_ app: XCUIApplication, _ body: [String: Any]) throws -> [String: Any] {
    guard let text = body["picture"] as? String, let data = Data(base64Encoded: text), let picture = Grey(png: data) else {
      throw Failure(description: "picture required")
    }
    let started = Date()
    let grey = try screen(app).edges()
    let captured = Date()
    let found = grey.matches(picture.edges(), count: (body["count"] as? NSNumber)?.intValue ?? 3)
    let frame = app.frame
    return [
      "matches": found.map { match -> [String: Any] in
        ["point": [Double(match.x) / Double(frame.width), Double(match.y) / Double(frame.height)].map { ($0 * 10000).rounded() / 10000 },
         "score": seconds(match.score)]
      },
      "captureMs": Int(captured.timeIntervalSince(started) * 1000), "matchMs": Int(Date().timeIntervalSince(captured) * 1000),
    ]
  }

  // MARK: The element tree

  /// Every element with a frame, in tree order, each with its parent's index in the list.
  /// `place` turns a frame into the app's own space, for elements that are not the app's.
  private func elements(_ root: XCUIElement, place: (CGRect) -> CGRect = { $0 }) throws -> [[String: Any]] {
    var list: [[String: Any]] = []
    func walk(_ node: XCUIElementSnapshot, parent: Int) {
      var index = parent
      if !node.frame.isEmpty {
        var item: [String: Any] = ["type": name(node.elementType), "frame": rect(place(node.frame))]
        if parent >= 0 { item["parent"] = parent }
        if !node.identifier.isEmpty { item["id"] = node.identifier }
        if !node.label.isEmpty { item["label"] = node.label }
        if !node.title.isEmpty { item["title"] = node.title }
        if let value = node.value.map({ "\($0)" }), !value.isEmpty { item["value"] = value }
        if let placeholder = node.placeholderValue, !placeholder.isEmpty { item["placeholder"] = placeholder }
        if !node.isEnabled { item["enabled"] = false }
        if node.isSelected { item["selected"] = true }
        index = list.count
        list.append(item)
      }
      for child in node.children { walk(child, parent: index) }
    }
    walk(try root.snapshot(), parent: -1)
    return list
  }

  /// Roles a person acts on; with names, identifiers and values they make up what the app says is there.
  private static let actionable: Set<XCUIElement.ElementType> = [
    .button, .cell, .textField, .secureTextField, .searchField, .textView, .switch, .toggle, .slider, .stepper,
    .picker, .pickerWheel, .segmentedControl, .link, .tab, .menuItem, .datePicker,
  ]

  /// A fingerprint of what the app says is on screen: elements with a name, identifier, value or an
  /// actionable role, with their frames. Moving to another screen or scrolling moves these; looping
  /// decoration the app leaves unnamed (12-01, Fold War's bobbing soldiers) does not.
  private func digest(_ app: XCUIApplication) throws -> String {
    var text = ""
    func walk(_ node: XCUIElementSnapshot) {
      let value = node.value.map { "\($0)" } ?? ""
      if !node.identifier.isEmpty || !node.label.isEmpty || !value.isEmpty || Commands.actionable.contains(node.elementType) {
        text += "\(node.elementType.rawValue)|\(node.identifier)|\(node.label)|\(value)|\(rect(node.frame))\n"
      }
      for child in node.children { walk(child) }
    }
    walk(try app.snapshot())
    return text
  }

  // MARK: Pictures of the screen

  /// The screen as grey, one byte per point, upright in the app's orientation. The screenshot is the
  /// device's portrait framebuffer, turned as the app sits on it.
  private func screen(_ app: XCUIApplication) throws -> Grey {
    guard let image = XCUIScreen.main.screenshot().image.cgImage else { throw Failure(description: "no screenshot") }
    let (frame, turn) = placed ?? (app.frame, placement(app))
    placed = (frame, turn)
    return Grey(image: image, width: Int(frame.width.rounded()), height: Int(frame.height.rounded()), turn: turn)
  }

  /// How the app sits on the device's portrait framebuffer, measured from where its own top edge lands on the
  /// screen (XCUICoordinate.screenPoint) — not taken from the device orientation, which an app need not follow
  /// (12-02, Fold War: with no Simulator window it launched the same way up whatever XCUIDevice.shared.orientation
  /// was set to). The top edge runs left to right on an upright app; downwards when the app's top is the screen's
  /// right edge, which a quarter turn stands up; upwards for three quarters; right to left when upside down.
  private func placement(_ app: XCUIApplication) -> Grey.Turn {
    let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).screenPoint
    let end = app.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0)).screenPoint
    let (dx, dy) = (end.x - start.x, end.y - start.y)
    if abs(dx) >= abs(dy) { return dx >= 0 ? .none : .half }
    return dy > 0 ? .quarter : .threeQuarters
  }

  /// Over a sideways app, the tree of a question from iOS has its frames on the upright portrait screen, while the
  /// question asked for its own frame gives it as the app sits (12-23). This is where the tree's frames lie in the app.
  private func inApp(_ app: XCUIApplication, _ question: XCUIElement) -> (CGRect) -> CGRect {
    let turn = placement(app), size = app.frame.size
    guard let listed = try? question.snapshot().frame, rect(listed) != rect(question.frame) else { return { $0 } }
    return { box in
      switch turn {
      case .none: return box
      case .quarter: return CGRect(x: box.minY, y: size.height - box.maxX, width: box.height, height: box.width)
      case .threeQuarters: return CGRect(x: size.width - box.maxY, y: box.minX, width: box.height, height: box.width)
      case .half: return CGRect(x: size.width - box.maxX, y: size.height - box.maxY, width: box.width, height: box.height)
      }
    }
  }

  // MARK: Values

  static let orientations: [UIDeviceOrientation: String] = [.portrait: "portrait", .landscapeLeft: "landscapeLeft", .landscapeRight: "landscapeRight"]
  /// How the app sits, named as the device orientation that shows it so when the device follows (12-01, with a
  /// Simulator window: landscapeLeft a quarter turn, landscapeRight three quarters).
  static let shown: [Grey.Turn: String] = [.none: "portrait", .quarter: "landscapeLeft", .threeQuarters: "landscapeRight", .half: "portraitUpsideDown"]

  private func coordinate(_ app: XCUIApplication, _ share: [Double]) -> XCUICoordinate {
    let frame = app.frame
    return app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: share[0] * frame.width, dy: share[1] * frame.height))
  }

  private func share(_ value: Any?, _ name: String) throws -> [Double] {
    guard let list = value as? [NSNumber], list.count == 2 else { throw Failure(description: "\(name) must be [x, y] shares of the app frame") }
    return list.map(\.doubleValue)
  }

  private func rectangle(_ value: Any?) -> CGRect? {
    guard let list = value as? [NSNumber], list.count == 4 else { return nil }
    return CGRect(x: list[0].doubleValue, y: list[1].doubleValue, width: list[2].doubleValue, height: list[3].doubleValue)
  }

  private func seconds(_ value: Double) -> Double { (value * 1000).rounded() / 1000 }

  private func rect(_ frame: CGRect) -> [Double] {
    [frame.minX, frame.minY, frame.width, frame.height].map { (value: CGFloat) -> Double in Double((value * 10).rounded()) / 10 }
  }

  private func state(_ state: XCUIApplication.State) -> String {
    switch state {
    case .notRunning: return "notRunning"
    case .runningBackgroundSuspended: return "suspended"
    case .runningBackground: return "background"
    case .runningForeground: return "foreground"
    default: return "unknown"
    }
  }

  private func name(_ type: XCUIElement.ElementType) -> String {
    let names: [XCUIElement.ElementType: String] = [
      .application: "application", .window: "window", .other: "other", .group: "group", .alert: "alert", .sheet: "sheet",
      .button: "button", .staticText: "text", .textField: "textField", .secureTextField: "secureTextField",
      .searchField: "searchField", .textView: "textView", .image: "image", .icon: "icon", .cell: "cell", .table: "table",
      .collectionView: "collectionView", .scrollView: "scrollView", .switch: "switch", .toggle: "toggle", .slider: "slider",
      .stepper: "stepper", .picker: "picker", .pickerWheel: "pickerWheel", .segmentedControl: "segmentedControl",
      .link: "link", .tab: "tab", .tabBar: "tabBar", .tabGroup: "tabGroup", .toolbar: "toolbar", .navigationBar: "navigationBar",
      .menu: "menu", .menuItem: "menuItem", .keyboard: "keyboard", .key: "key", .webView: "webView", .map: "map",
      .progressIndicator: "progressIndicator", .activityIndicator: "activityIndicator", .pageIndicator: "pageIndicator",
      .statusBar: "statusBar", .scrollBar: "scrollBar", .datePicker: "datePicker",
    ]
    return names[type] ?? "type\(type.rawValue)"
  }
}
