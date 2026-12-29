#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
plutil -lint Daymark.xcodeproj/project.pbxproj Daymark/Info.plist Daymark/Daymark.entitlements Daymark/PrivacyInfo.xcprivacy
swiftc Daymark/SleepNights.swift Daymark/DaymarkSite.swift Tests/main.swift -o "$tmp/check"
"$tmp/check"

if [ "${1:-}" = "--typecheck" ]; then
    sdk=$(xcrun --sdk macosx --show-sdk-path)
    support="$sdk/System/iOSSupport"
    swiftc -typecheck -whole-module-optimization -target "$(uname -m)-apple-ios16.0-macabi" \
        -sdk "$sdk" -F "$support/System/Library/Frameworks" \
        -I "$support/usr/include" -I "$support/usr/lib/swift" Daymark/*.swift
    echo "Swift type-check passed with the Mac Catalyst SDK."
fi
