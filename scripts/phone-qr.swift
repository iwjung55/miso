import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

let destination = URL(fileURLWithPath: CommandLine.arguments[1])
let filter = CIFilter(name: "CIQRCodeGenerator")!
filter.setValue(FileHandle.standardInput.readDataToEndOfFile(), forKey: "inputMessage")
filter.setValue("M", forKey: "inputCorrectionLevel")
let image = filter.outputImage!.transformed(by: CGAffineTransform(scaleX: 10, y: 10))
let canvas = image.composited(over: CIImage(color: .white)).cropped(to: image.extent.insetBy(dx: -45, dy: -45))
let rendered = CIContext(options: [.useSoftwareRenderer: true]).createCGImage(canvas, from: canvas.extent)!
let out = CGImageDestinationCreateWithURL(destination as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(out, rendered, nil)
if !CGImageDestinationFinalize(out) { exit(1) }
