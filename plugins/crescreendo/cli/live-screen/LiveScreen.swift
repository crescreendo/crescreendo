// Shows one Simulator's screen, live, to one web page on this Mac: Crescreendo's editor.
//
// It reads the Simulator's own framebuffer (CoreSimulator and SimulatorKit, which Apple does not document), so it needs
// no window, no screen-recording permission and nothing in the app. An Xcode that moves these breaks it: then it ends
// and says why, and everything else in the tools goes on without it. The way in was learned from serve-sim
// (github.com/EvanBacon/serve-sim, Apache-2.0); no code is taken from it.
//
// The user can take the app over there and hand it back (`Turn`): then their finger and keys go the same way back into the
// Simulator, and the AI's commands wait.
//
// It listens on 127.0.0.1 alone and accepts a connection only with this run's token, from the editor's own origin.
// What the AI does to the app comes from the other commands (src/live-screen.ts `tellLive`) as lines of `events.jsonl`
// in the run's folder, and goes on to the page: a tap as it is made, a screenshot as it is taken, the finished set.
//   LIVE_SCREEN_TOKEN=<token> live-screen <developer-dir> <udid> <editor-origin> <run-folder>
import AVFoundation
import CoreMedia
import Foundation
import ImageIO
import IOSurface
import Network
import ObjectiveC
import UniformTypeIdentifiers
import VideoToolbox

struct Failure: Error, CustomStringConvertible { let description: String }

func say(_ object: [String: Any]) {
  let data = try! JSONSerialization.data(withJSONObject: object, options: [.sortedKeys])
  FileHandle.standardOutput.write(data + Data("\n".utf8))
}

// MARK: The Simulator's framebuffer

final class Framebuffer {
  let name: String
  /// None when this Xcode takes no touches this way: then the page shows the Simulator, and cannot be used on it.
  let hands: Hands?
  private let device: NSObject
  private let displays: [NSObject]
  private static let read = NSSelectorFromString("framebufferSurface")

  init(developerDir: String, udid: String) throws {
    for path in ["/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator",
                 developerDir + "/Library/PrivateFrameworks/SimulatorKit.framework/SimulatorKit"] where dlopen(path, RTLD_NOW) == nil {
      // SimulatorKit moved in Xcode 27; CoreSimulator alone has listed the displays so far.
      if path.hasSuffix("CoreSimulator") { throw Failure(description: "simulator-screen-unavailable: no CoreSimulator") }
    }
    typealias ErrorOut = UnsafeMutablePointer<NSError?>?
    let shared = NSSelectorFromString("sharedServiceContextForDeveloperDir:error:"), defaultSet = NSSelectorFromString("defaultDeviceSetWithError:")
    guard let context: AnyClass = NSClassFromString("SimServiceContext"), let method = class_getClassMethod(context, shared) else {
      throw Failure(description: "simulator-screen-unavailable: this Xcode has no SimServiceContext")
    }
    let open = unsafeBitCast(method_getImplementation(method), to: (@convention(c) (AnyObject, Selector, NSString, ErrorOut) -> NSObject?).self)
    guard let service = open(context, shared, developerDir as NSString, nil), service.responds(to: defaultSet) else {
      throw Failure(description: "simulator-screen-unavailable: the Simulator service did not open")
    }
    let devicesOf = unsafeBitCast(service.method(for: defaultSet), to: (@convention(c) (AnyObject, Selector, ErrorOut) -> NSObject?).self)
    guard let devices = devicesOf(service, defaultSet, nil)?.value(forKey: "devices") as? [NSObject],
          let device = devices.first(where: { ($0.value(forKey: "UDID") as? NSUUID)?.uuidString == udid }) else {
      throw Failure(description: "device-not-found:\(udid)")
    }
    self.device = device
    hands = Hands(device)
    name = device.value(forKey: "name") as? String ?? "Simulator"
    guard Framebuffer.booted(device) else { throw Failure(description: "device-not-booted:\(udid)") }
    let descriptor = NSSelectorFromString("descriptor")
    let ports = (device.value(forKey: "io") as? NSObject)?.value(forKey: "ioPorts") as? [NSObject] ?? []
    displays = ports.compactMap { $0.responds(to: descriptor) ? $0.perform(descriptor)?.takeUnretainedValue() as? NSObject : nil }
      .filter { $0.responds(to: Framebuffer.read) }
    if displays.isEmpty { throw Failure(description: "simulator-screen-unavailable: this Simulator lists no display") }
  }

  private static func booted(_ device: NSObject) -> Bool { (device.value(forKey: "state") as? NSNumber)?.intValue == 3 }
  var isBooted: Bool { Framebuffer.booted(device) }

  /// The device's own screen: the largest live surface (the others are external displays, empty until one is connected).
  func surface() -> IOSurface? {
    displays.compactMap { $0.perform(Framebuffer.read)?.takeUnretainedValue() }
      .map { unsafeBitCast($0, to: IOSurface.self) }
      .max { IOSurfaceGetWidth($0) * IOSurfaceGetHeight($0) < IOSurfaceGetWidth($1) * IOSurfaceGetHeight($1) }
  }
}

// MARK: The user's hands

/// A finger and a keyboard, passed on to the Simulator the way Apple's own Simulator window does.
final class Hands {
  private typealias FingerMessage = @convention(c) (UnsafePointer<CGPoint>, UnsafePointer<CGPoint>?, UInt32, Int32, Int32, Double, Double, Double, Double) -> UnsafeMutableRawPointer?
  private typealias KeyMessage = @convention(c) (UInt32, UInt32) -> UnsafeMutableRawPointer?
  private typealias Send = @convention(c) (AnyObject, Selector, UnsafeMutableRawPointer, Bool, AnyObject?, AnyObject?) -> Void
  private static let sending = NSSelectorFromString("sendWithMessage:freeWhenDone:completionQueue:completion:")
  private let client: NSObject, send: Send, fingerMessage: FingerMessage, keyMessage: KeyMessage

  init?(_ device: NSObject) {
    let everywhere = UnsafeMutableRawPointer(bitPattern: -2), opening = NSSelectorFromString("initWithDevice:error:"), allocating = NSSelectorFromString("alloc")
    guard let finger = dlsym(everywhere, "IndigoHIDMessageForMouseNSEvent"), let key = dlsym(everywhere, "IndigoHIDMessageForKeyboardArbitrary"),
          let kind = NSClassFromString("_TtC12SimulatorKit24SimDeviceLegacyHIDClient") as? NSObject.Type,
          kind.instancesRespond(to: opening), kind.instancesRespond(to: Hands.sending),
          let empty = (kind as AnyObject).perform(allocating)?.takeUnretainedValue() as? NSObject else { return nil }
    let open = unsafeBitCast(empty.method(for: opening), to: (@convention(c) (AnyObject, Selector, AnyObject, UnsafeMutablePointer<NSError?>?) -> NSObject?).self)
    guard let client = open(empty, opening, device, nil) else { return nil }
    self.client = client
    send = unsafeBitCast(client.method(for: Hands.sending), to: Send.self)
    fingerMessage = unsafeBitCast(finger, to: FingerMessage.self)
    keyMessage = unsafeBitCast(key, to: KeyMessage.self)
  }

  /// `at` in shares of the screen as it stands upright. A finger that is down already moves there.
  func finger(_ at: CGPoint, down: Bool) {
    var at = at
    if let message = fingerMessage(&at, nil, 0x32, down ? 1 : 2, 0, 1, 1, 1, 1) { send(client, Hands.sending, message, true, nil, nil) }
  }
  /// A key by its number in the USB standard (HID usage page 7).
  func key(_ usage: UInt32, down: Bool) {
    if let message = keyMessage(usage, down ? 1 : 2) { send(client, Hands.sending, message, true, nil, nil) }
  }
}

/// `crescreendo sim user` (src/user-walk.ts), which keeps what the user does in one turn. It is begun ahead of the turn: by
/// then it has the runner at hand, starts it where it had ended, and keeps it from ending for want of use. The user never
/// waits for it: what it is told before it is ready it deals with then.
final class Keeper {
  private let process = Process(), into = Pipe()
  private var answer = Data()
  /// All that came before is put away, so it has been told to record.
  private(set) var hasBegun = false
  /// The user did something that it is to keep.
  private(set) var isUsed = false
  /// It puts away what it has, and hears nothing further.
  private(set) var isClosing = false
  /// It has put away what the user did. It may still be at the copy of the recording that goes up.
  private(set) var isDone = false
  /// What it was told after the user had handed the app back: it hears that only if it was not closing by then.
  private var unheard: [[String: Any]]?
  /// It is closing, and never heard these.
  var closed: ([[String: Any]]) -> Void = { _ in }

  init?(udid: String) {
    let environment = ProcessInfo.processInfo.environment, out = Pipe()
    guard let node = environment["LIVE_SCREEN_NODE"], let tools = environment["LIVE_SCREEN_TOOLS"] else { return nil }
    process.executableURL = URL(fileURLWithPath: node)
    process.arguments = [tools, "sim", "user", "--device", udid]
    process.environment = environment.filter { $0.key != "LIVE_SCREEN_TOKEN" }
    process.standardInput = into; process.standardOutput = out; process.standardError = FileHandle.nullDevice
    out.fileHandleForReading.readabilityHandler = { [weak self] handle in
      let data = handle.availableData
      if data.isEmpty { handle.readabilityHandler = nil; return }
      DispatchQueue.main.async { self?.hear(data) }
    }
    guard (try? process.run()) != nil else { return nil }
  }

  var isRunning: Bool { process.isRunning }
  var hasEnded: Bool { isDone || !process.isRunning }
  var endedWell: Bool { isDone || !process.isRunning && process.terminationStatus == 0 }

  /// `changed`: when the screen last did.
  func ask(changed: Int) { send(["asked": true, "changed": changed]) }
  func begin() { hasBegun = true; send(["begin": true]) }
  /// It has nothing to keep and records nothing yet, so nobody need wait for its end.
  var isBlank: Bool { !isUsed && !hasBegun }
  func tell(_ message: [String: Any]) {
    if ["down", "key", "enter"].contains(where: { message[$0] != nil }) { isUsed = true }
    if unheard != nil { unheard!.append(message) } else if message["back"] != nil { unheard = [] }
    send(message)
  }
  private func send(_ message: [String: Any]) {
    try? into.fileHandleForWriting.write(contentsOf: JSONSerialization.data(withJSONObject: message) + Data([10]))
  }
  func end() { try? into.fileHandleForWriting.close() }
  func terminate() { process.terminate() }

  private func hear(_ data: Data) {
    answer.append(data)
    while let end = answer.firstIndex(of: 10) {
      let said = try? JSONSerialization.jsonObject(with: answer[answer.startIndex..<end]) as? [String: Any]
      answer.removeSubrange(answer.startIndex...end)
      if said?["on"] != nil, let told = unheard, let on = told.firstIndex(where: { $0["on"] != nil }) {
        // It hears all up to the next time they hand it back.
        unheard = told[on...].firstIndex { $0["back"] != nil }.map { Array(told[($0 + 1)...]) }
      }
      if said?["closing"] != nil, !isClosing {
        isClosing = true
        closed(unheard ?? [])
      }
      if said?["done"] != nil { isDone = true; self.end() }
    }
  }
}

/// Codex's record of a conversation, a line for each thing that happens in it. What it last says of a turn, that it has
/// begun or is over, is whether the AI is at work.
final class Record {
  let path: String
  private var known: UInt64 = 0, rests = false
  private static let turns = ["task_started": false, "turn_started": false, "task_complete": true, "turn_complete": true, "turn_aborted": true]
    .map { (mark: Data("\"payload\":{\"type\":\"\($0)\"".utf8), rests: $1) }
  /// Longer than any of the marks: one may lie across two pieces, or be written only in part yet.
  private static let overlap: UInt64 = 64, piece: UInt64 = 1 << 20

  init(_ path: String) { self.path = path }

  var isResting: Bool {
    guard let file = FileHandle(forReadingAtPath: path) else { return false }
    defer { try? file.close() }
    guard let size = try? file.seekToEnd(), size != known else { return rests }
    let since = known > size ? 0 : known - min(known, Self.overlap)
    known = size
    // Back from its end, for the last counts.
    var end = size
    while end > since {
      let start = max(since, end - min(end, Self.piece))
      guard (try? file.seek(toOffset: start)) != nil, let text = try? file.read(upToCount: Int(min(size, end + Self.overlap) - start)) else { break }
      let last = Self.turns.compactMap { turn in text.range(of: turn.mark, options: .backwards).map { (at: $0.lowerBound, rests: turn.rests) } }.max { $0.at < $1.at }
      if let last { rests = last.rests; break }
      end = start
    }
    return rests
  }
}

/// The app is the AI's until the user takes it over in the editor, and again once they hand it back. The AI's commands
/// read the turn in the run's folder (src/turn.ts): `turn.json` is there from the moment the user asks until what they
/// did is put away, and a file in `acting` for as long as a command of the AI's is under way, which is waited for: it
/// ends as soon as it has made its touch, and says `saving` where only what it did is still being put away.
/// What the user does is kept by the tools themselves (`crescreendo sim user`, src/user-walk.ts), told of each touch and
/// of each key that something was typed, never what.
final class Turn {
  enum State: String { case ai, taking, user, giving }
  private(set) var state = State.ai { didSet { if state != oldValue { since = Date(); changed() } } }
  /// Told when the turn goes on.
  var changed: () -> Void = {}
  private let folder: URL, udid: String
  private var since = Date(), seen = Date()
  private var hands: Hands?
  /// Keeps what they do now. What they do is kept as the AI's own steps are.
  private var keeper: Keeper?
  /// Those that still put away what came before: the next begins to record after them.
  private var closing: [Keeper] = []
  /// The next turn's. One is begun for a page, and after each turn; one that ends by itself is not begun again until then.
  private var standby: Keeper?, hasStandby = false
  private var keeps = false
  /// The user lets it be recorded. Paused, they go on with the app and nobody is told what they do.
  var isRecorded = true {
    didSet {
      guard isRecorded != oldValue, state == .taking || state == .user else { return }
      if isRecorded { startKeeper() } else { letGo() }
      changed()
    }
  }
  /// What was done while the recording was paused, and while it should have been kept and was not.
  private var unrecorded = false, lost = false
  private var finger: (down: Date, at: CGPoint, to: CGPoint, moved: Date?)?
  private var trembles = false
  private var keysDown: Set<UInt32> = []
  private var lastDrew = Date(), drew: Date?, toldDrawn = Date.distantPast
  private var record: Record?

  init(folder: URL, udid: String) { self.folder = folder; self.udid = udid }

  private var isKept: Bool { state == .user && keeper != nil }
  var message: [String: Any] { ["type": "turn", "by": state.rawValue, "kept": isKept] }
  private func file(_ name: String) -> URL { folder.appendingPathComponent(name) }
  private func time(_ date: Date = Date()) -> Int { Int(date.timeIntervalSince1970 * 1000) }

  /// `keeps`: it is the AI's walk they take over, not only a look into the app from the finished set.
  func take(with hands: Hands?, keeps: Bool) {
    guard let hands else { return }
    if state == .giving {
      // The AI has not had it since: they go on where they were.
      self.hands = hands; seen = Date()
      if let keeper, !keeper.isClosing, !keeper.hasEnded { keeper.tell(["on": true]) } else { startKeeper() }
      state = .user
      return
    }
    guard state == .ai else { return }
    self.hands = hands; self.keeps = keeps && FileManager.default.fileExists(atPath: file("walk.json").path)
    unrecorded = false; lost = false; seen = Date()
    try? Data("{}".utf8).write(to: file("turn.json"), options: .atomic)
    startKeeper()
    state = aiTouches ? .taking : .user
  }

  func give() {
    guard state == .taking || state == .user else { return }
    if let finger { hands?.finger(finger.to, down: false); self.finger = nil }
    keysDown.forEach { hands?.key($0, down: false) }
    keysDown = []
    if let keeper { if keeper.isBlank { keeper.end(); self.keeper = nil } else { keeper.tell(["back": true]) } }
    // They may want it back at once.
    hasStandby = false
    state = .giving
  }

  private func did() { if keeper == nil { if isRecorded { lost = true } else { unrecorded = true } } }

  /// `watched`: the page they use it on is there, and `staged`: it is the AI's stage. `on`: the Simulator is.
  func tick(watched: Bool, staged: Bool, on: Bool) {
    prepare(staged && on)
    guard state != .ai else { return }
    let now = Date()
    // iOS hears nothing of a finger that rests where it was, and takes its lift for a flick, however long it rested
    // (12-23: a list went on 600 points). So it trembles, by a third of a point.
    if let finger {
      trembles.toggle()
      hands?.finger(CGPoint(x: finger.to.x, y: finger.to.y + (trembles ? finger.to.y > 0.5 ? -0.0004 : 0.0004 : 0)), down: true)
    }
    if watched { seen = now }
    if state != .giving, !on || now.timeIntervalSince(seen) > 10 { give() }
    if state == .user, now.timeIntervalSince(toldDrawn) > 0.1 { tellDrawn() }
    if state == .taking, !aiTouches { state = .user }
    if state == .giving, now.timeIntervalSince(since) > 120 { (closing + [keeper].compactMap { $0 }).forEach { $0.terminate() } }
    closing.filter(\.hasEnded).forEach(account)
    closing.removeAll(where: \.hasEnded)
    if let ended = keeper, ended.hasEnded {
      account(ended)
      keeper = nil
      // The page says that what they do now is not kept.
      if state == .user { changed() }
    }
    if let keeper, !keeper.hasBegun, closing.isEmpty, state != .giving || keeper.isUsed, !aiActs { keeper.begin() }
    if state == .giving, keeper == nil, closing.isEmpty { finish() }
  }

  /// What it kept is only there if it ended well.
  private func account(_ ended: Keeper) { if ended.isUsed, !ended.endedWell { lost = true } }

  private func finish() {
    if lost || unrecorded {
      try? FileManager.default.createDirectory(at: file("user"), withIntermediateDirectories: true)
      let said: [String: Any] = ["kept": false, "lost": lost, "paused": unrecorded]
      try? JSONSerialization.data(withJSONObject: said).write(to: file("user/\(time()).json"), options: .atomic)
    }
    hands = nil; drew = nil
    // They have had it for what they were asked.
    for name in ["ask.json", "turn.json"] { try? FileManager.default.removeItem(at: file(name)) }
    state = .ai
  }

  /// What the AI's commands under way say of themselves.
  private var acting: [String] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: file("acting").path)) ?? []
    return names.filter { name in Int32(name).map { kill($0, 0) == 0 || errno == EPERM } ?? false }
      .compactMap { try? String(contentsOf: file("acting/\($0)"), encoding: .utf8) }
  }
  /// A command of the AI's is under way.
  var aiActs: Bool { !acting.isEmpty }
  private var aiTouches: Bool { acting.contains { $0 != "saving" } }

  private func read(_ path: URL) -> [String: Any]? { (try? Data(contentsOf: path)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
  /// The program such a file names runs.
  private func runs(_ said: [String: Any]) -> Bool { (said["pid"] as? Int).map { kill(Int32($0), 0) == 0 || errno == EPERM } ?? false }

  /// The AI whose commands these are is there to go on: its program runs, and does not say that it rests. One that was
  /// never named is taken to be.
  var aiIsThere: Bool {
    guard !aiActs, let worker = read(file("worker.json")) else { return true }
    guard runs(worker) else { return false }
    if let path = worker["record"] as? String {
      if record?.path != path { record = Record(path) }
      return !record!.isResting
    }
    return (worker["session"] as? String).flatMap { read(URL(fileURLWithPath: $0)) }?["status"] as? String != "idle"
  }

  /// What the AI has asked the user to do in the app, while its command waits for them (src/turn.ts `askUser`).
  var asks: String? {
    guard let ask = read(file("ask.json")), runs(ask), let worker = read(file("worker.json")), runs(worker) else { return nil }
    return ask["what"] as? String
  }

  private func prepare(_ wanted: Bool) {
    if !wanted { standby?.end(); standby = nil; hasStandby = false; return }
    guard !hasStandby, state == .ai || state == .giving else { return }
    hasStandby = true
    if standby?.isRunning != true { standby = Keeper(udid: udid) }
  }

  /// The one that kept what came before puts that away.
  private func letGo() {
    guard let keeper else { return }
    if keeper.isBlank { keeper.end() } else { keeper.tell(["back": true]); closing.append(keeper) }
    self.keeper = nil
  }

  /// A new one keeps what they do from here on, and `messages`, which the last one no longer heard.
  private func startKeeper(_ messages: [[String: Any]] = []) {
    guard keeps, isRecorded else { return }
    if let keeper { closing.append(keeper) }
    let next = standby?.isRunning == true ? standby : Keeper(udid: udid)
    standby = nil
    keeper = next
    next?.closed = { [weak self, weak next] unheard in
      guard let self, let next, next === keeper else { return }
      // They had it again already, or had even done something and handed it back.
      let missed = unheard.filter { $0["on"] == nil }
      guard state == .user || missed.contains(where: { $0["down"] != nil || $0["key"] != nil || $0["enter"] != nil }) else { return }
      startKeeper(missed)
    }
    next?.ask(changed: time(lastDrew))
    messages.forEach { next?.tell($0) }
  }

  private func tell(_ message: [String: Any]) { keeper?.tell(message) }

  private func tellDrawn() {
    guard let at = drew else { return }
    toldDrawn = Date(); drew = nil
    tell(["changed": time(at)])
  }
  /// The Simulator's screen has changed.
  func screenDrew(_ at: Date) { lastDrew = at; if state == .user { drew = at } }

  func finger(_ phase: String, _ at: CGPoint) {
    guard state == .user, let hands else { return }
    let now = Date(), at = CGPoint(x: min(1, max(0, at.x)), y: min(1, max(0, at.y)))
    if phase == "down", finger == nil {
      did()
      finger = (now, at, at, nil)
      // What changed before is not what comes of this touch.
      tellDrawn()
      tell(["down": time(now)])
      hands.finger(at, down: true)
    } else if var finger {
      if finger.moved == nil, hypot(at.x - finger.at.x, at.y - finger.at.y) > 0.01 { finger.moved = now }
      finger.to = at
      self.finger = finger
      hands.finger(at, down: phase != "up")
      guard phase == "up" else { return }
      self.finger = nil
      tell(["touch": ["at": [finger.at.x, finger.at.y], "to": [at.x, at.y], "held": (finger.moved ?? now).timeIntervalSince(finger.down)], "t": time(finger.down), "end": time(now)])
    }
  }

  func key(_ usage: UInt32, down: Bool) {
    guard state == .user, (4...0xE7).contains(usage) else { return }
    did()
    if down { keysDown.insert(usage) } else { keysDown.remove(usage) }
    // What changed before is what was typed, not what comes of Return.
    if down, usage == 0x28 || usage == 0x58 { tellDrawn(); tell(["enter": time()]) }
    // Shift and its like type nothing by themselves.
    else if down, usage < 0xE0 { tell(["key": time()]) }
    hands?.key(usage, down: down)
  }

  /// Text the user copied on the Mac goes onto the Simulator's own clipboard, and is pasted there.
  func paste(_ text: String) {
    guard state == .user else { return }
    let process = Process(), into = Pipe()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/xcrun")
    process.arguments = ["simctl", "pbcopy", udid]
    process.standardInput = into; process.standardOutput = FileHandle.nullDevice; process.standardError = FileHandle.nullDevice
    process.terminationHandler = { [weak self] _ in
      DispatchQueue.main.async { for (usage, down) in [(0xE3, true), (0x19, true), (0x19, false), (0xE3, false)] as [(UInt32, Bool)] { self?.key(usage, down: down) } }
    }
    guard (try? process.run()) != nil else { return }
    DispatchQueue.global().async { try? into.fileHandleForWriting.write(contentsOf: Data(text.utf8)); try? into.fileHandleForWriting.close() }
  }
}

// MARK: One picture, and the video

/// A copy of the surface, taken while the Simulator is not drawing on it.
func copy(_ surface: IOSurface, pool: CVPixelBufferPool?) -> CVPixelBuffer? {
  var made: CVPixelBuffer?
  if let pool { CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made) }
  else { CVPixelBufferCreate(nil, IOSurfaceGetWidth(surface), IOSurfaceGetHeight(surface), kCVPixelFormatType_32BGRA, nil, &made) }
  guard let buffer = made, IOSurfaceLock(surface, .readOnly, nil) == 0 else { return nil }
  defer { IOSurfaceUnlock(surface, .readOnly, nil) }
  CVPixelBufferLockBaseAddress(buffer, [])
  defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
  guard let to = CVPixelBufferGetBaseAddress(buffer) else { return nil }
  let from = IOSurfaceGetBaseAddress(surface), width = IOSurfaceGetWidth(surface) * 4
  let fromRow = IOSurfaceGetBytesPerRow(surface), toRow = CVPixelBufferGetBytesPerRow(buffer)
  for row in 0..<IOSurfaceGetHeight(surface) { memcpy(to + row * toRow, from + row * fromRow, width) }
  return buffer
}

/// The screen as it is, every pixel: what goes into the design.
/// `side`: how the app sits on the screen, which is always read upright (simulator.ts UPRIGHT).
func png(_ surface: IOSurface, side: String? = nil) -> Data? {
  guard let buffer = copy(surface, pool: nil) else { return nil }
  CVPixelBufferLockBaseAddress(buffer, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
  let space = (IOSurfaceCopyValue(surface, kIOSurfaceColorSpace)).flatMap { CGColorSpace(propertyListPlist: $0) } ?? CGColorSpace(name: CGColorSpace.sRGB)!
  let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: CVPixelBufferGetWidth(buffer), height: CVPixelBufferGetHeight(buffer),
    bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: space,
    bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
  let data = NSMutableData()
  guard let image = context?.makeImage().flatMap({ upright($0, side) }), let out = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else { return nil }
  CGImageDestinationAddImage(out, image, nil)
  return CGImageDestinationFinalize(out) ? data as Data : nil
}

func upright(_ image: CGImage, _ side: String?) -> CGImage? {
  guard side == "landscapeLeft" || side == "landscapeRight" else { return image }
  let width = image.width, height = image.height
  guard let context = CGContext(data: nil, width: height, height: width, bitsPerComponent: 8, bytesPerRow: 0, space: image.colorSpace!, bitmapInfo: image.bitmapInfo.rawValue) else { return nil }
  context.interpolationQuality = .none
  if side == "landscapeRight" { context.translateBy(x: 0, y: CGFloat(width)); context.rotate(by: -.pi / 2) }
  else { context.translateBy(x: CGFloat(height), y: 0); context.rotate(by: .pi / 2) }
  context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  return context.makeImage()
}

/// H.264 as WebCodecs takes it: a configuration, then length-prefixed frames.
final class Encoder {
  private var session: VTCompressionSession?
  private var pool: CVPixelBufferPool?
  private var size = (width: 0, height: 0)
  private var described: Data?
  let configured: (_ codec: String, _ description: Data, _ width: Int, _ height: Int) -> Void
  /// `changed`: the screen is not as it was; a picture is also sent again to come out sharp, or whole.
  let encoded: (_ sample: CMSampleBuffer, _ frame: Data, _ key: Bool, _ changed: Bool) -> Void
  /// The encoder may keep whoever gives it a picture waiting, for long when it is just made or the Mac encodes something
  /// else: it is given them apart, so the user's hands are never held up. `isBusy`: it has not taken the last one yet.
  private let work = DispatchQueue(label: "encode", qos: .userInteractive)
  private(set) var isBusy = false

  init(configured: @escaping (String, Data, Int, Int) -> Void, encoded: @escaping (CMSampleBuffer, Data, Bool, Bool) -> Void) {
    self.configured = configured
    self.encoded = encoded
  }

  private func open(_ width: Int, _ height: Int) throws {
    if let session { VTCompressionSessionInvalidate(session) }
    session = nil; pool = nil
    let source = [kCVPixelBufferPixelFormatTypeKey: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey: width,
      kCVPixelBufferHeightKey: height, kCVPixelBufferIOSurfacePropertiesKey: [:] as [String: Any]] as [CFString: Any]
    CVPixelBufferPoolCreate(nil, nil, source as CFDictionary, &pool)
    // Made for a screen that is watched as it changes: a browser shows each picture as it comes, where it holds back
    // fourteen of an ordinary stream's (12-23). An encoder without it still shows the screen, later.
    var status = noErr
    for specification in [[kVTVideoEncoderSpecification_EnableLowLatencyRateControl: true] as CFDictionary, nil] {
      status = VTCompressionSessionCreate(allocator: nil, width: Int32(width), height: Int32(height), codecType: kCMVideoCodecType_H264,
        encoderSpecification: specification, imageBufferAttributes: source as CFDictionary, compressedDataAllocator: nil, outputCallback: nil, refcon: nil,
        compressionSessionOut: &session)
      if status == noErr { break }
    }
    guard status == noErr, let session else { throw Failure(description: "video-encoder-unavailable:\(status)") }
    for (key, value) in [(kVTCompressionPropertyKey_RealTime, true), (kVTCompressionPropertyKey_AllowFrameReordering, false),
                         (kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_ConstrainedHigh_AutoLevel), (kVTCompressionPropertyKey_ExpectedFrameRate, 60),
                         (kVTCompressionPropertyKey_AverageBitRate, 24_000_000), (kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, 10),
                         // The colours as Apple's own recorder describes them.
                         (kVTCompressionPropertyKey_ColorPrimaries, kCMFormatDescriptionColorPrimaries_ITU_R_709_2), (kVTCompressionPropertyKey_TransferFunction, kCMFormatDescriptionTransferFunction_sRGB),
                         (kVTCompressionPropertyKey_YCbCrMatrix, kCMFormatDescriptionYCbCrMatrix_ITU_R_709_2)] as [(CFString, Any)] {
      VTSessionSetProperty(session, key: key, value: value as CFTypeRef)
    }
    size = (width, height)
  }

  /// A viewer that has just come needs the configuration again, and a whole picture to start from.
  func restart() { described = nil }

  func encode(_ surface: IOSurface, key: Bool, changed: Bool, failed: @escaping (Error) -> Void) {
    let whole = key || described == nil
    isBusy = true
    work.async { [weak self] in
      do { try self?.give(surface, whole, changed) } catch { DispatchQueue.main.async { failed(error) } }
      DispatchQueue.main.async { self?.isBusy = false }
    }
  }

  private func give(_ surface: IOSurface, _ whole: Bool, _ changed: Bool) throws {
    let width = IOSurfaceGetWidth(surface), height = IOSurfaceGetHeight(surface)
    if session == nil || size != (width, height) { try open(width, height) }
    guard let session, let buffer = copy(surface, pool: pool) else { return }
    let time = CMClockGetTime(CMClockGetHostTimeClock())
    VTCompressionSessionEncodeFrame(session, imageBuffer: buffer, presentationTimeStamp: time, duration: .invalid,
      frameProperties: whole ? [kVTEncodeFrameOptionKey_ForceKeyFrame: true] as CFDictionary : nil, infoFlagsOut: nil) { [weak self] status, _, sample in
      guard status == noErr, let sample, let block = CMSampleBufferGetDataBuffer(sample) else { return }
      DispatchQueue.main.async { self?.send(sample, block, changed) }
    }
  }

  private func send(_ sample: CMSampleBuffer, _ block: CMBlockBuffer, _ changed: Bool) {
    let notes = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: false) as? [[CFString: Any]]
    let key = !(notes?.first?[kCMSampleAttachmentKey_NotSync] as? Bool ?? false)
    if key, let format = CMSampleBufferGetFormatDescription(sample),
       let atoms = CMFormatDescriptionGetExtension(format, extensionKey: kCMFormatDescriptionExtension_SampleDescriptionExtensionAtoms) as? [String: Any],
       let avcC = atoms["avcC"] as? Data, avcC.count > 3, avcC != described {
      described = avcC
      let size = CMVideoFormatDescriptionGetDimensions(format)
      configured(String(format: "avc1.%02x%02x%02x", avcC[avcC.startIndex + 1], avcC[avcC.startIndex + 2], avcC[avcC.startIndex + 3]), avcC, Int(size.width), Int(size.height))
    }
    guard described != nil else { return }
    var frame = Data(count: CMBlockBufferGetDataLength(block))
    let length = frame.count
    guard frame.withUnsafeMutableBytes({ CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: $0.baseAddress!) }) == noErr else { return }
    encoded(sample, frame, key, changed)
  }
}

/// A take (src/recording.ts), while the run's folder says where it goes: what the page is sent, kept in a file. A
/// recorder of its own, as `simctl io recordVideo` is, needs the Mac's encoder a second time, and the two hold each other
/// up for seconds (12-23). Its log says when it began and ended, as Apple's says.
final class Recorder {
  let file: URL
  private let writer: AVAssetWriter
  private var input: AVAssetWriterInput?
  /// Paused, the last picture before stands until it goes on, so that its time stays that of the clock.
  var isRunning = true { didSet { if isRunning, !oldValue { isCut = true } } }
  private var isCut = false
  /// It begins with a whole picture, and goes on with one.
  var needsWhole: Bool { isRunning && (input == nil || isCut) }

  init(_ file: URL) throws {
    self.file = file
    writer = try AVAssetWriter(outputURL: file, fileType: .mp4)
    // What is there so far can be read even if this program is ended.
    writer.movieFragmentInterval = CMTime(seconds: 2, preferredTimescale: 600)
  }

  func add(_ sample: CMSampleBuffer, key: Bool) {
    guard isRunning, key || !isCut else { return }
    isCut = false
    if input == nil, key {
      let input = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: CMSampleBufferGetFormatDescription(sample))
      input.expectsMediaDataInRealTime = true
      writer.add(input)
      let time = CMSampleBufferGetPresentationTimeStamp(sample), ago = CMClockGetTime(CMClockGetHostTimeClock()) - time
      guard writer.startWriting() else { log("Error: \(writer.error.map { "\($0)" } ?? "the file cannot be written")"); return }
      writer.startSession(atSourceTime: time)
      self.input = input
      log("Recording started \(Int((Date().timeIntervalSince1970 - ago.seconds) * 1000))")
    }
    if let input, input.isReadyForMoreMediaData { input.append(sample) }
  }

  func end() {
    guard let input else { log("Recording completed"); return }
    writer.endSession(atSourceTime: CMClockGetTime(CMClockGetHostTimeClock()))
    input.markAsFinished()
    writer.finishWriting { [self] in log("Recording completed") }
  }

  private func log(_ line: String) {
    let log = file.deletingLastPathComponent().appendingPathComponent("record.log")
    let before = (try? Data(contentsOf: log)) ?? Data()
    try? (before + Data((line + "\n").utf8)).write(to: log, options: .atomic)
  }
}

/// The walk so far, for the page's timeline: what the screen showed while the AI or the user did something to the app. It
/// grows only as the screen changes: the time an AI thinks, or a screen stands still, counts for a moment at most. Kept
/// as a file, which every page reads from its beginning, however late it comes. Each entry is its length (4 bytes),
/// kind (1: 0 a frame, 1 a whole one, 2 how to decode those after it), when it was (8, microseconds since 1970), its place
/// in the walk (4, milliseconds) and its bytes; numbers have their high byte first.
final class Reel {
  /// A screen that stands still counts for this much.
  private static let stillSeconds = 1.0
  private let file: URL
  private var writer: FileHandle?, reader: FileHandle?
  private(set) var length: UInt64 = 0
  /// Which walk it is: a page that holds another begins again.
  private(set) var number = 0
  var isRunning = false { didSet { if isRunning != oldValue { hasBegun = false; waiting = [] } } }
  /// It goes on from a whole picture each time.
  private(set) var hasBegun = false
  private var described: Data?
  private var waiting: [(Data, Bool, Double)] = []
  private var changed: (time: Double, place: Int)?
  private var place = -1

  init(folder: URL) { file = folder.appendingPathComponent("reel"); restart() }

  func restart() {
    FileManager.default.createFile(atPath: file.path, contents: nil, attributes: [.posixPermissions: 0o600])
    writer = try? FileHandle(forWritingTo: file); reader = try? FileHandle(forReadingFrom: file)
    number += 1; length = 0; hasBegun = false; described = nil; waiting = []; changed = nil; place = -1
  }

  func add(_ frame: Data, key: Bool, changed isNew: Bool, time: Double, configuration: [String: Any]?) {
    guard isRunning, hasBegun || key else { return }
    hasBegun = true
    // What stands there as it goes on is kept only once something happens; at the beginning, at once.
    guard isNew || place < 0 else {
      if waiting.isEmpty, !key { write(frame, key, time) } else { waiting.append((frame, key, time)) }
      return
    }
    if key, let configuration, let data = try? JSONSerialization.data(withJSONObject: configuration, options: .sortedKeys), data != described { waiting = [] ; describe(data, time) }
    else if let first = waiting.first, first.1, let configuration, let data = try? JSONSerialization.data(withJSONObject: configuration, options: .sortedKeys), data != described { describe(data, first.2) }
    waiting.forEach { write($0.0, $0.1, $0.2) }
    waiting = []
    write(frame, key, time)
    self.changed = (time, place)
  }

  private func describe(_ data: Data, _ time: Double) { described = data; append(2, time, max(0, place), data) }
  private func write(_ frame: Data, _ key: Bool, _ time: Double) {
    place = max(place + 1, changed.map { $0.place + Int(min(time - $0.time, Reel.stillSeconds) * 1000) } ?? 0)
    append(key ? 1 : 0, time, place, frame)
  }
  private func append(_ kind: UInt8, _ time: Double, _ place: Int, _ data: Data) {
    var entry = Data()
    withUnsafeBytes(of: UInt32(data.count + 13).bigEndian) { entry.append(contentsOf: $0) }
    entry.append(kind)
    withUnsafeBytes(of: Int64(time * 1_000_000).bigEndian) { entry.append(contentsOf: $0) }
    withUnsafeBytes(of: UInt32(place).bigEndian) { entry.append(contentsOf: $0) }
    entry.append(data)
    guard let writer, (try? writer.write(contentsOf: entry)) != nil else { return }
    length += UInt64(entry.count)
  }

  /// As much as goes in one message; the page knows by it that more is behind (live-take.ts `PART_BYTES`).
  static let part = 1 << 20
  /// What comes after `offset`.
  func read(from offset: UInt64) -> Data? {
    guard offset < length, let reader, (try? reader.seek(toOffset: offset)) != nil else { return nil }
    return try? reader.read(upToCount: Reel.part)
  }
}

// MARK: What the AI does

/// The lines the other commands add to the run's folder. A page that comes later is told what still stands: when the
/// work began, the app, the screenshots so far and the finished set, not each tap that was made.
final class Events {
  private let file: URL
  private var offset: UInt64 = 0
  private var rest = Data()
  private(set) var standing: [[String: Any]] = []
  /// When the AI last did anything.
  private(set) var last = Date()
  /// The set is there.
  var isDone: Bool { standing.contains { $0["type"] as? String == "open" } }
  /// What a page has found or asked for, told to all as the other commands' lines are.
  func add(_ event: [String: Any]) {
    guard let line = try? JSONSerialization.data(withJSONObject: event), let handle = try? FileHandle(forWritingTo: file) else { return }
    defer { try? handle.close() }
    _ = try? handle.seekToEnd()
    try? handle.write(contentsOf: line + Data([10]))
  }
  init(folder: URL) { file = folder.appendingPathComponent("events.jsonl") }

  func read() -> [[String: Any]] {
    var facts = stat()
    guard stat(file.path, &facts) == 0, UInt64(facts.st_size) > offset, let handle = try? FileHandle(forReadingFrom: file) else { return [] }
    defer { try? handle.close() }
    try? handle.seek(toOffset: offset)
    guard let more = try? handle.readToEnd() else { return [] }
    offset += UInt64(more.count)
    rest.append(more)
    var events: [[String: Any]] = []
    while let end = rest.firstIndex(of: 10) {
      if let event = try? JSONSerialization.jsonObject(with: rest[rest.startIndex..<end]) as? [String: Any] { events.append(event) }
      rest.removeSubrange(rest.startIndex...end)
    }
    for event in events {
      last = Date()
      let type = event["type"] as? String
      if type == "start" { standing = [] }
      // The app is walked from its beginning: again, or for another flow.
      if type == "walk" { standing.removeAll { ["walk", "step", "section", "cut", "uncut"].contains($0["type"] as? String) } }
      if type == "capture", let step = event["step"] as? String { standing.removeAll { $0["type"] as? String == "capture" && $0["step"] as? String == step } }
      if type != "act" { standing.append(event) }
    }
    return events
  }
}

// MARK: The page that watches

/// Everything below runs on the main queue.
final class Viewer {
  let connection: NWConnection
  /// Messages the page has not taken yet. A page that falls behind misses frames until the next whole picture.
  var waiting = 0
  var behind = true
  /// It shows the Simulator until there is a set, and goes on to the set by itself; a set's editor does not.
  var isStage: Bool { kind == "stage" }
  /// It only follows what becomes of the work, without the screen and the screenshots (live-work.ts).
  var isList: Bool { kind == "list" }
  /// What it says it is, first of all.
  var kind: String?
  /// How much it has of which walk, and that it is still taking the last of it.
  var reel = (number: 0, offset: UInt64(0), isBusy: false)
  init(_ connection: NWConnection) { self.connection = connection }

  func send(_ data: Data, text: Bool, done: @escaping () -> Void = {}) {
    waiting += 1
    let context = NWConnection.ContentContext(identifier: "message", metadata: [NWProtocolWebSocket.Metadata(opcode: text ? .text : .binary)])
    connection.send(content: data, contentContext: context, isComplete: true, completion: .contentProcessed { [weak self] _ in self?.waiting -= 1; done() })
  }
  func tell(_ object: [String: Any]) { send(try! JSONSerialization.data(withJSONObject: object), text: true) }
}

final class LiveScreen {
  private var framebuffer: Framebuffer
  private let reopen: () throws -> Framebuffer
  /// The Simulator is shut down. The page stays, for the AI may boot it again.
  private var off = false
  private let listener: NWListener
  private let folder: URL
  private let events: Events
  private let turn: Turn
  /// The user has paused the recording: the walk's timeline and a take stand still, and what they do is not kept. The
  /// commands know it by the file `paused` (src/turn.ts).
  private var isPaused = false
  /// When the screen last changed, told to the page once it stands still: a screenshot taken since shows what is there.
  private var changedAt = Date(), toldStill = false
  /// There is an AI to go on with the app.
  private var aiIsThere = true
  /// What the AI has asked the user to do.
  private var asks: String?
  private var viewers: [ObjectIdentifier: Viewer] = [:]
  private var surface: IOSurface?
  private var seed: UInt32 = 0
  private var ticks = 0
  private var still = 0
  private var asked = 0
  private var lastSeen = Date()
  private var configuration: [String: Any]?
  private var encoder: Encoder!
  private var recorder: Recorder?
  private let reel: Reel
  private var timer: DispatchSourceTimer!

  init(open: @escaping () throws -> Framebuffer, udid: String, origin: String, token: String, folder: URL) throws {
    framebuffer = try open()
    reopen = open
    self.folder = folder
    events = Events(folder: folder)
    turn = Turn(folder: folder, udid: udid)
    reel = Reel(folder: folder)
    let socket = NWProtocolWebSocket.Options()
    socket.autoReplyPing = true
    socket.setClientRequestHandler(.main) { protocols, headers in
      // A page cannot set headers on a WebSocket, so the token comes as the protocol it asks for.
      let from = headers.first { $0.name.lowercased() == "origin" }?.value
      guard from == origin, protocols.contains(token) else { return .init(status: .reject, subprotocol: nil) }
      return .init(status: .accept, subprotocol: token)
    }
    let tcp = NWProtocolTCP.Options()
    tcp.noDelay = true
    let parameters = NWParameters(tls: nil, tcp: tcp)
    parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
    parameters.defaultProtocolStack.applicationProtocols.insert(socket, at: 0)
    listener = try NWListener(using: parameters)
    encoder = Encoder(configured: { [weak self] codec, description, width, height in
      let configuration: [String: Any] = ["type": "video", "codec": codec, "description": description.base64EncodedString(), "width": width, "height": height]
      self?.configuration = configuration
      self?.count()
      self?.viewers.values.forEach { $0.tell(configuration) }
    }, encoded: { [weak self] sample, frame, key, changed in
      self?.recorder?.add(sample, key: key)
      let ago = CMClockGetTime(CMClockGetHostTimeClock()) - CMSampleBufferGetPresentationTimeStamp(sample)
      self?.reel.add(frame, key: key, changed: changed, time: Date().timeIntervalSince1970 - ago.seconds, configuration: self?.configuration)
      self?.send(frame, key, CMTimeConvertScale(CMSampleBufferGetPresentationTimeStamp(sample), timescale: 1_000_000, method: .default).value)
    })
    turn.changed = { [weak self] in
      guard let self else { return }
      tellAsks()
      viewers.values.filter { !$0.isList }.forEach { $0.tell(self.turn.message) }
    }
  }

  func start() {
    listener.stateUpdateHandler = { [framebuffer, listener] state in
      if case .ready = state { say(["port": Int(listener.port!.rawValue), "name": framebuffer.name]) }
      if case .failed(let error) = state { say(["error": "live-screen-listen:\(error)"]); exit(1) }
    }
    listener.newConnectionHandler = { [weak self] in self?.accept($0) }
    listener.start(queue: .main)
    timer = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
    timer.schedule(deadline: .now(), repeating: 1.0 / 60, leeway: .milliseconds(1))
    timer.setEventHandler { [weak self] in self?.tick() }
    timer.resume()
  }

  private func accept(_ connection: NWConnection) {
    let viewer = Viewer(connection), id = ObjectIdentifier(viewer)
    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        self?.receive(viewer)
      case .failed, .cancelled: self?.viewers[id] = nil; self?.count()
      default: break
      }
    }
    connection.start(queue: .main)
  }

  /// The page has said what it is, and is told all that still stands.
  private func greet(_ viewer: Viewer) {
    viewers[ObjectIdentifier(viewer)] = viewer
    viewer.tell(device)
    events.standing.forEach { pass($0.merging(["past": true]) { $1 }, to: viewer) }
    guard !viewer.isList else { return }
    viewer.tell(turn.message)
    viewer.tell(["type": "ai", "there": aiIsThere])
    viewer.tell(["type": "ask", "what": asks ?? NSNull()])
    viewer.tell(stillness)
    encoder.restart()
    seed = 0
  }

  private func tellAsks() {
    guard turn.asks != asks else { return }
    asks = turn.asks
    viewers.values.filter { !$0.isList }.forEach { $0.tell(["type": "ask", "what": asks ?? NSNull()]) }
  }

  /// How many pages wait for the set, for the command that would open one more, and how large the screen is.
  private func count() {
    var watching = ["stages": viewers.values.filter(\.isStage).count]
    if let size = configuration { watching["width"] = size["width"] as? Int; watching["height"] = size["height"] as? Int }
    try? JSONSerialization.data(withJSONObject: watching).write(to: folder.appendingPathComponent("watching.json"), options: .atomic)
  }

  private var device: [String: Any] { ["type": "device", "name": off ? NSNull() : framebuffer.name, "hands": framebuffer.hands != nil] }

  /// A screenshot is sent with its picture, right after the message that names it.
  private func pass(_ event: [String: Any], to viewer: Viewer) {
    guard event["type"] as? String == "capture" else { viewer.tell(event); return }
    if viewer.isList { return }
    guard let path = event["path"] as? String, let picture = FileManager.default.contents(atPath: path) else { return }
    viewer.tell(event.filter { $0.key != "path" })
    viewer.send(Data([3]) + picture, text: false)
  }

  /// The commands know one program for a Simulator: the one in `run.json`.
  private var isKnown: Bool {
    guard let text = try? Data(contentsOf: folder.appendingPathComponent("run.json")), let run = try? JSONSerialization.jsonObject(with: text) as? [String: Any] else { return false }
    return run["pid"] as? Int == Int(getpid())
  }

  private func end(_ code: Int32) -> Never {
    viewers.values.forEach { $0.connection.cancel() }
    // It may be another's by now.
    if isKnown { try? FileManager.default.removeItem(at: folder) }
    exit(code)
  }

  private func receive(_ viewer: Viewer) {
    viewer.connection.receiveMessage { [weak self] data, context, _, error in
      let kind = (context?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata)?.opcode
      guard let self, error == nil, kind != .close else { viewer.connection.cancel(); return }
      switch data.flatMap({ String(data: $0, encoding: .utf8) }) {
      case "picture":
        if !off, let surface = framebuffer.surface(), let picture = png(surface) { viewer.send(Data([2]) + picture, text: false) }
        else { viewer.tell(["type": "no-picture"]) }
      case let said? where ["stage", "editor", "list"].contains(said):
        let isNew = viewer.kind == nil
        viewer.kind = said
        if isNew { greet(viewer) }
        count()
      case let said? where said.range(of: #"^opened /([a-z]{2}/)?dashboard/apps/[\w-]+/edit$"#, options: .regularExpression) != nil:
        if !events.isDone { events.add(["type": "open", "path": String(said.dropFirst(7))]) }
      case "take" where !viewer.isList && !off: turn.take(with: framebuffer.hands, keeps: viewer.isStage)
      case "give" where !viewer.isList: turn.give()
      case "pause" where viewer.isStage: record(false)
      case "resume" where viewer.isStage: record(true)
      case "shoot" where viewer.isStage && !off: shoot()
      case nil where viewer.isStage && kind == .binary: shot(data ?? Data())
      case let said? where viewer.isStage && said.range(of: #"^((cut|keep) \d{1,15} \d{1,15}|uncut) \d{1,15}$"#, options: .regularExpression) != nil:
        let words = said.split(separator: " ")
        let at = Int(words.last!)!
        events.add(words[0] == "uncut" ? ["type": "uncut", "at": at] : ["type": "cut", "out": words[0] == "cut", "from": Int(words[1])!, "to": Int(words[2])!, "at": at])
      case let said? where !viewer.isList && viewer.kind != nil: use(said)
      default: break
      }
      receive(viewer)
    }
  }

  private func record(_ on: Bool) {
    guard on == isPaused else { return }
    isPaused = !on
    let mark = folder.appendingPathComponent("paused")
    if on { try? FileManager.default.removeItem(at: mark) } else { try? Data().write(to: mark); reel.isRunning = false }
    recorder?.isRunning = on
    turn.isRecorded = on
    events.add(["type": "recording", "on": on, "at": Int(Date().timeIntervalSince1970 * 1000)])
  }

  /// The user takes a screenshot of a moment of the walk: the page sends when it was, and its picture.
  private func shot(_ message: Data) {
    let head = message.prefix(9), picture = message.dropFirst(9)
    guard head.first == 1, picture.starts(with: [0x89, 0x50, 0x4E, 0x47]) else { return }
    let at = head.dropFirst().reduce(UInt64(0)) { $0 << 8 | UInt64($1) }
    guard at <= UInt64(Date().timeIntervalSince1970 * 1000) else { return }
    keep(Data(picture), Int(at))
  }

  /// The user takes a screenshot: every pixel of the screen as it is now.
  private func shoot() {
    let at = Int(Date().timeIntervalSince1970 * 1000), side = events.standing.last { $0["type"] as? String == "side" }?["side"] as? String
    guard let surface = framebuffer.surface(), let picture = png(surface, side: side) else { return }
    keep(picture, at)
  }

  /// The user's screenshots are kept beside the flow. The AI is told of each with whatever it does next (src/turn.ts).
  private func keep(_ picture: Data, _ at: Int) {
    let walk = (try? Data(contentsOf: folder.appendingPathComponent("walk.json"))).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
    let place = ((walk?["flow"] as? String).map { URL(fileURLWithPath: $0).deletingLastPathComponent() } ?? folder).appendingPathComponent("by-user-shots")
    let file = place.appendingPathComponent("\(at).png"), untold = folder.appendingPathComponent("shots")
    do {
      for directory in [place, untold] { try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true) }
      try picture.write(to: file, options: .atomic)
      try Data(file.path.utf8).write(to: untold.appendingPathComponent("\(at)"), options: .atomic)
    } catch { return }
    events.add(["type": "capture", "id": "user-\(at)", "path": file.path, "at": at])
  }

  /// `finger down 0.5 0.31`, `finger move …`, `finger up …`, `key 4 down`, `key 4 up`, `paste <text>`.
  private func use(_ said: String) {
    if said.hasPrefix("paste ") { turn.paste(String(said.dropFirst(6))); return }
    let words = said.split(separator: " ").map(String.init)
    if words.count == 4, words[0] == "finger", let x = Double(words[2]), let y = Double(words[3]), x.isFinite, y.isFinite { turn.finger(words[1], CGPoint(x: x, y: y)) }
    if words.count == 3, words[0] == "key", let usage = UInt32(words[1]) { turn.key(usage, down: words[2] == "down") }
  }

  private func tick() {
    ticks += 1
    turn.tick(watched: viewers.values.contains { !$0.isList }, staged: viewers.values.contains(where: \.isStage), on: !off)
    if ticks % 60 == 0 {
      let there = turn.aiIsThere
      if there != aiIsThere { aiIsThere = there; viewers.values.filter { !$0.isList }.forEach { $0.tell(["type": "ai", "there": there]) } }
      tellAsks()
      // The command that began it was stopped before it could say so, or another has taken its place.
      if ticks >= 600, !isKnown { end(0) }
      if !off, !framebuffer.isBooted {
        off = true; surface = nil
        viewers.values.forEach { $0.tell(device) }
      } else if off, framebuffer.isBooted, let again = try? reopen() {
        framebuffer = again; off = false; seed = 0
        encoder.restart()
        viewers.values.forEach { $0.behind = true; $0.tell(device) }
      }
      // It stays for the work, whether or not a page is open, and ends when the set is there and nobody looks any more:
      // a set's own editor has no use for a Simulator that is shut down, and one that is loaded again is back at once.
      // Work the AI never finished is over after a day.
      if !events.isDone || recorder != nil || viewers.values.contains(where: { $0.isStage || !$0.isList && !off }) { lastSeen = Date() }
      if Date().timeIntervalSince(lastSeen) > 60 || !events.isDone && Date().timeIntervalSince(events.last) > 86_400 { end(0) }
    }
    for event in events.read() {
      if ["start", "walk"].contains(event["type"] as? String) { reel.restart() }
      if event["type"] as? String == "start" { record(true) }
      viewers.values.forEach { pass(event, to: $0) }
    }
    if ticks % 6 == 0 {
      reel.isRunning = !off && !isPaused && (turn.state == .user || turn.aiActs)
      viewers.values.filter(\.isStage).forEach(sendReel)
    }
    let take = (try? String(contentsOf: folder.appendingPathComponent("record"), encoding: .utf8)).map { URL(fileURLWithPath: $0) }
    if take != recorder?.file {
      recorder?.end()
      recorder = take.flatMap { try? Recorder($0) }
      recorder?.isRunning = !isPaused
    }
    guard recorder != nil || reel.isRunning || viewers.values.contains(where: { !$0.isList }), !off, !encoder.isBusy else { return }
    // Asking for the surface goes to another process, so it is asked again only now and then; its seed is in shared memory.
    if surface == nil || ticks % 15 == 0 { surface = framebuffer.surface() }
    guard let surface else { return }
    let now = IOSurfaceGetSeed(surface)
    // A page that has just come, or was too busy to take every picture, starts again from a whole one once it has taken
    // what it was sent, whether or not the screen still changes. One that does not come out is asked for again.
    let whole = ticks - asked >= 10 && (recorder?.needsWhole ?? false || reel.isRunning && !reel.hasBegun || viewers.values.contains { !$0.isList && $0.behind && $0.waiting < 2 })
    if whole { asked = ticks }
    let changed = now != seed
    if changed {
      seed = now; still = 0; changedAt = Date()
      turn.screenDrew(changedAt)
      if toldStill { tellStill(false) }
    } else {
      // The last picture of a change is the one that stays: sent again, it comes out sharp.
      still += 1
      if still == 6 { tellStill(true) }
      guard whole || still == 6 || still == 12 else { return }
    }
    encoder.encode(surface, key: whole, changed: changed) { [weak self] error in say(["error": "\(error)"]); self?.end(1) }
  }

  private func tellStill(_ isStill: Bool) {
    toldStill = isStill
    viewers.values.filter(\.isStage).forEach { $0.tell(stillness) }
  }
  private var stillness: [String: Any] { ["type": "still", "since": toldStill ? Int(changedAt.timeIntervalSince1970 * 1000) : NSNull()] }

  /// The walk goes to the page as the file has it, a piece at a time.
  private func sendReel(to viewer: Viewer) {
    if viewer.reel.number != reel.number { viewer.reel = (reel.number, 0, viewer.reel.isBusy); viewer.tell(["type": "reel"]) }
    guard !viewer.reel.isBusy, let more = reel.read(from: viewer.reel.offset), !more.isEmpty else { return }
    viewer.reel.offset += UInt64(more.count); viewer.reel.isBusy = true
    viewer.send(Data([4]) + more, text: false) { [weak self, weak viewer] in
      guard let viewer else { return }
      viewer.reel.isBusy = false
      if more.count == Reel.part { self?.sendReel(to: viewer) }
    }
  }

  private func send(_ frame: Data, _ key: Bool, _ time: Int64) {
    var message = Data([key ? 1 : 0])
    withUnsafeBytes(of: time.bigEndian) { message.append(contentsOf: $0) }
    message.append(frame)
    for viewer in viewers.values where !viewer.isList {
      if viewer.waiting > 6 { viewer.behind = true }
      if viewer.behind && !key { continue }
      viewer.behind = false
      viewer.send(message, text: false)
    }
  }
}

let arguments = CommandLine.arguments
do {
  guard arguments.count == 5, let token = ProcessInfo.processInfo.environment["LIVE_SCREEN_TOKEN"], token.count >= 32 else {
    throw Failure(description: "usage: LIVE_SCREEN_TOKEN=<token> live-screen <developer-dir> <udid> <editor-origin> <run-folder>")
  }
  // One that keeps the user's walk may end first.
  signal(SIGPIPE, SIG_IGN)
  let live = try LiveScreen(open: { try Framebuffer(developerDir: arguments[1], udid: arguments[2]) }, udid: arguments[2], origin: arguments[3], token: token,
    folder: URL(fileURLWithPath: arguments[4], isDirectory: true))
  live.start()
  withExtendedLifetime(live) { dispatchMain() }
} catch {
  say(["error": "\(error)"])
  exit(1)
}
