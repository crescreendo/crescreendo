import XCTest

/// The Crescreendo app runner: one long UI test that serves commands from the Crescreendo CLI on the Mac
/// and drives another app installed in the same Simulator. It sees (element tree, screen pictures) and
/// acts (tap, type, swipe); deciding what to tap and when to stop stays with the Mac-side tools.
final class RunnerTests: XCTestCase {
  private let commands = Commands()

  /// XCTest reports an action it could not do (typing while nothing has keyboard focus) as a test failure
  /// and carries on, so the command that asked would look done (12-03). While a command runs, such a
  /// failure is the command's failure instead.
  override func record(_ issue: XCTIssue) {
    if commands.running { commands.record(issue: issue.compactDescription) } else { super.record(issue) }
  }

  func testServe() throws {
    let environment = ProcessInfo.processInfo.environment
    let port = UInt16(environment["CRESCREENDO_RUNNER_PORT"] ?? "") ?? 0
    let idle = Double(environment["CRESCREENDO_RUNNER_IDLE_SECONDS"] ?? "") ?? 1800
    let commands = self.commands
    var last = Date()
    let server = try CommandServer(port: port, token: environment["CRESCREENDO_RUNNER_TOKEN"] ?? "", leave: commands.leave) { request in
      last = Date()
      return commands.handle(request)
    }
    server.start()
    // Ends on /quit, or when nobody has asked anything for `idle` seconds (a forgotten runner).
    while !commands.finished, Date().timeIntervalSince(last) < idle {
      RunLoop.main.run(mode: .default, before: Date().addingTimeInterval(0.05))
    }
    endLeftSessions(environment["CRESCREENDO_RUNNER_LEFT"] ?? "")
  }

  /// The processes that would crash when this test ends (`leftSessions` in ios-runner.ts) are ended first, without a crash;
  /// iOS starts its own again. A pid whose start second differs is another process by now.
  private func endLeftSessions(_ list: String) {
    for item in list.split(separator: ",") {
      let parts = item.split(separator: ":").compactMap { Int($0) }
      guard parts.count == 2, let pid = pid_t(exactly: parts[0]) else { continue }
      var name = [CTL_KERN, KERN_PROC, KERN_PROC_PID, pid], info = kinfo_proc(), size = MemoryLayout<kinfo_proc>.stride
      guard sysctl(&name, 4, &info, &size, nil, 0) == 0, size > 0, info.kp_proc.p_starttime.tv_sec == parts[1] else { continue }
      kill(pid, SIGKILL)
    }
  }
}
