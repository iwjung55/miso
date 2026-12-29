#!/bin/sh
set -eu
case "$#:${1:-}" in
    0:|1:--typecheck|1:--webkit|1:--release) ;;
    2:--archive)
        [ -d "$2/Products/Applications/Demi.app" ] || { echo "Expected a Demi .xcarchive." >&2; exit 2; }
        archive=$(cd "$2" && pwd)
        ;;
    *) echo "Usage: ios/test.sh [--typecheck | --webkit | --release | --archive path.xcarchive]" >&2; exit 2 ;;
esac
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
plutil -lint Daymark.xcodeproj/project.pbxproj Daymark/Info.plist Daymark/Daymark.entitlements Daymark/PrivacyInfo.xcprivacy
xmllint --noout Daymark.xcodeproj/xcshareddata/xcschemes/Demi.xcscheme
swiftc Daymark/DiaryFile.swift Daymark/SleepNights.swift Daymark/DaymarkSite.swift Tests/main.swift -o "$tmp/check"
"$tmp/check"

if [ "${1:-}" = "--typecheck" ]; then
    if sdk=$(xcrun --sdk iphoneos --show-sdk-path 2>/dev/null); then
        xcrun --sdk iphoneos swiftc -typecheck -whole-module-optimization \
            -target arm64-apple-ios16.0 -sdk "$sdk" Daymark/*.swift
        echo "Swift type-check passed with the iPhoneOS SDK."
        exit 0
    fi
    sdk=$(xcrun --sdk macosx --show-sdk-path)
    support="$sdk/System/iOSSupport"
    swiftc -typecheck -whole-module-optimization -target "$(uname -m)-apple-ios16.0-macabi" \
        -sdk "$sdk" -F "$support/System/Library/Frameworks" \
        -I "$support/usr/include" -I "$support/usr/lib/swift" Daymark/*.swift
    echo "Swift type-check passed with the Mac Catalyst SDK."
fi

if [ "${1:-}" = "--webkit" ]; then
    swiftc Daymark/DiaryFile.swift Daymark/DaymarkSite.swift Daymark/SleepNights.swift \
        Daymark/SleepConnection.swift Daymark/HealthBridge.swift Tests/WebKitSmoke.swift -o "$tmp/browser"
    "$tmp/browser" "$PWD/Daymark/Web/index.html"
fi

if [ "${1:-}" = "--release" ]; then
    if ! xcrun --sdk iphoneos --show-sdk-path >/dev/null 2>&1; then
        echo "Unsigned Release build requires full Xcode with the iPhoneOS SDK. No build performed." >&2
        exit 1
    fi
    xcodebuild -project Daymark.xcodeproj -scheme Demi -configuration Release \
        -destination 'generic/platform=iOS' -derivedDataPath "$tmp/build" CODE_SIGNING_ALLOWED=NO build
    app="$tmp/build/Build/Products/Release-iphoneos/Demi.app"
    xcrun lipo "$app/Demi" -verify_arch arm64
    swift Tests/CheckProduct.swift "$app"
    echo "Unsigned Release passed. Signing and device checks are still required."
fi

if [ "${1:-}" = "--archive" ]; then
    app="$archive/Products/Applications/Demi.app"
    xcrun lipo "$app/Demi" -verify_arch arm64
    codesign --verify --deep --strict "$app"
    codesign --display --entitlements - --xml "$app" > "$tmp/signed.plist"
    swift Tests/CheckProduct.swift "$app" "$tmp/signed.plist"
    echo "Local signature and signed entitlements passed. Validate distribution in Xcode Organizer."
fi
