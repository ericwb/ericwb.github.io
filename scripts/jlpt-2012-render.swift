import AppKit
import PDFKit

// Usage: swift scripts/jlpt-2012-render.swift N4V.pdf /private/tmp/jlpt2012-hi-V
guard CommandLine.arguments.count == 3,
      let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else { exit(1) }
for index in 0..<document.pageCount {
    guard let page = document.page(at: index) else { continue }
    let bounds = page.bounds(for: .mediaBox)
    let image = page.thumbnail(of: NSSize(width: bounds.width * 2.5, height: bounds.height * 2.5), for: .mediaBox)
    guard let tiff = image.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let png = bitmap.representation(using: .png, properties: [:]) else { continue }
    try png.write(to: URL(fileURLWithPath: "\(CommandLine.arguments[2])-\(index).png"))
}
print("rendered \(document.pageCount) pages")
