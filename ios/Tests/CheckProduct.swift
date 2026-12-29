// Run from ios/test.sh. Inspect the actual .app, including plist values merged
// by Xcode. No credentials, provisioning changes or network access required.
import Foundation

struct ProductCheck: Error, CustomStringConvertible {
    let description: String
    init(_ message: String) { description = message }
}
typealias Plist = [String: Any]

func readPlist(_ file: URL) throws -> Plist {
    let data = try Data(contentsOf: file)
    guard let plist = try PropertyListSerialization.propertyList(from: data, format: nil) as? Plist else {
        throw ProductCheck("Invalid plist at \(file.lastPathComponent)")
    }
    return plist
}

func releaseSettings() throws -> Plist {
    let project = try readPlist(URL(fileURLWithPath: "Daymark.xcodeproj/project.pbxproj"))
    guard let objects = project["objects"] as? [String: Plist],
          let target = objects.values.first(where: {
              $0["isa"] as? String == "PBXNativeTarget" && $0["name"] as? String == "Demi"
          }),
          let list = target["buildConfigurationList"] as? String,
          let configurations = objects[list]?["buildConfigurations"] as? [String],
          let release = configurations.compactMap({ objects[$0] }).first(where: { $0["name"] as? String == "Release" }),
          let settings = release["buildSettings"] as? Plist else { throw ProductCheck("Missing Demi Release target") }
    return settings
}

func checkProduct(_ app: URL, entitlements: Plist?) throws {
    let target = try releaseSettings()
    let source = URL(fileURLWithPath: "Daymark", isDirectory: true)
    let template = try readPlist(source.appendingPathComponent("Info.plist"))
    let info = try readPlist(app.appendingPathComponent("Info.plist"))
    guard let bundle = info["CFBundleIdentifier"] as? String, !bundle.isEmpty,
          bundle == target["PRODUCT_BUNDLE_IDENTIFIER"] as? String,
          let version = info["CFBundleShortVersionString"] as? String,
          version == target["MARKETING_VERSION"] as? String,
          let build = info["CFBundleVersion"] as? String, build == target["CURRENT_PROJECT_VERSION"] as? String,
          info["CFBundleDisplayName"] as? String == "Demi",
          info["CFBundleExecutable"] as? String == "Demi",
          info["DTPlatformName"] as? String == "iphoneos",
          info["UIDeviceFamily"] as? [Int] == [1] else {
        throw ProductCheck("Product identity, version or iPhone platform differs from the Release target.")
    }
    guard let scenes = info["UIApplicationSceneManifest"] as? Plist,
          let configurations = scenes["UISceneConfigurations"] as? Plist,
          let roles = configurations["UIWindowSceneSessionRoleApplication"] as? [Plist],
          roles.first?["UISceneDelegateClassName"] as? String == "Demi.SceneDelegate",
          let launch = info["UILaunchScreen"] as? Plist, launch["UIColorName"] as? String == "LaunchBackground",
          let icons = info["CFBundleIcons"] as? Plist, let primary = icons["CFBundlePrimaryIcon"] as? Plist,
          primary["CFBundleIconName"] as? String == "AppIcon",
          FileManager.default.fileExists(atPath: app.appendingPathComponent("Assets.car").path) else {
        throw ProductCheck("Missing launch, scene or app icon configuration.")
    }
    let permissions = ["NSHealthShareUsageDescription", "NSPhotoLibraryAddUsageDescription"]
    for key in permissions {
        guard let text = info[key] as? String, !text.isEmpty, text == template[key] as? String else {
            throw ProductCheck("Missing or changed purpose text for \(key).")
        }
    }
    guard info["NSHealthUpdateUsageDescription"] == nil, info["NSAppTransportSecurity"] == nil,
          info["NSLocalNetworkUsageDescription"] == nil else {
        throw ProductCheck("Unexpected write or network permission.")
    }
    let privacy = try readPlist(app.appendingPathComponent("PrivacyInfo.xcprivacy"))
    let expected = try readPlist(source.appendingPathComponent("PrivacyInfo.xcprivacy"))
    guard NSDictionary(dictionary: privacy).isEqual(to: expected) else { throw ProductCheck("Privacy manifest mismatch.") }
    for name in ["Web/index.html", "Notices.txt"] {
        let bytes = try Data(contentsOf: app.appendingPathComponent(name))
        guard !bytes.isEmpty, bytes == (try Data(contentsOf: source.appendingPathComponent(name))) else {
            throw ProductCheck("Packaged \(name) differs from this candidate.")
        }
    }
    if let entitlements {
        guard entitlements["com.apple.developer.healthkit"] as? Bool == true,
              entitlements["com.apple.developer.healthkit.background-delivery"] as? Bool != true,
              let team = entitlements["com.apple.developer.team-identifier"] as? String, !team.isEmpty,
              let appID = entitlements["application-identifier"] as? String, appID.hasSuffix("." + bundle),
              !appID.hasPrefix(".") else {
            throw ProductCheck("Missing signing identity or incorrect signed HealthKit entitlements.")
        }
        if let configured = target["DEVELOPMENT_TEAM"] as? String, !configured.isEmpty, configured != team {
            throw ProductCheck("Signed team differs from Release settings.")
        }
        if entitlements["get-task-allow"] as? Bool == true {
            print("Development signature. Recheck the distribution signature after export.")
        }
    }
    print("Verified iPhone product \(bundle) \(version) (\(build)), launch resources, purpose text and local payload.")
}

do {
    let args = CommandLine.arguments
    guard (2...3).contains(args.count) else { throw ProductCheck("Expected Demi.app and optional signed entitlements.") }
    let entitlements = args.count == 3 ? try readPlist(URL(fileURLWithPath: args[2])) : nil
    try checkProduct(URL(fileURLWithPath: args[1], isDirectory: true), entitlements: entitlements)
} catch {
    print("iPhone product check failed. \(error)")
    exit(1)
}
