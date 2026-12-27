# Render all 3 pages of poster-vat-ly-3-trang.pdf to PNG + stitch side-by-side 3-panel overview
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
[void][Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
})[0]

function Await-Op($op, $resultType) {
    $netTask = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}
function Await-Action($act) {
    $netTask = $asTaskAction.Invoke($null, @($act))
    $netTask.Wait(-1) | Out-Null
}

$pdfPath = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\pdf\poster-vat-ly-3-trang.pdf'
$outDir  = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\physical'

$sf = Await-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdfPath)) ([Windows.Storage.StorageFile])
$pdfDoc = Await-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($sf)) ([Windows.Data.Pdf.PdfDocument])
Write-Host "WinRT loaded physical PDF: $($pdfDoc.PageCount) pages"

function Render-Page($pageIdx, $destWidth, $outPng) {
    $page = $pdfDoc.GetPage($pageIdx)
    $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $opts = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $opts.DestinationWidth = [uint32]$destWidth
    Await-Action ($page.RenderToStreamAsync($stream, $opts))
    $size = [uint32]$stream.Size
    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
    Await-Op ($reader.LoadAsync($size)) ([uint32]) | Out-Null
    $bytes = New-Object byte[] $size
    $reader.ReadBytes($bytes)
    [System.IO.File]::WriteAllBytes($outPng, $bytes)
    $reader.Dispose()
    $stream.Dispose()
    $page.Dispose()
    Write-Host "Rendered page $($pageIdx + 1) -> $outPng ($($bytes.Length) bytes)"
}

# Render at true >= 2K-3K height (3240 px tall: wings = 1080x3240, center = 2160x3240, stitched = 4412x3280 4K!)
Render-Page 0 1080 (Join-Path $outDir 'preview_trang_1_canh_trai.png')
Render-Page 1 2160 (Join-Path $outDir 'preview_trang_2_tam_giua.png')
Render-Page 2 1080 (Join-Path $outDir 'preview_trang_3_canh_phai.png')

# Stitch combined triptych overview (200x150 cm exhibition view)
& 'c:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Scripts\python.exe' -c "
from PIL import Image
p1 = Image.open(r'$outDir\preview_trang_1_canh_trai.png')
p2 = Image.open(r'$outDir\preview_trang_2_tam_giua.png')
p3 = Image.open(r'$outDir\preview_trang_3_canh_phai.png')
gap = 18
h = max(p1.height, p2.height, p3.height)
w = p1.width + p2.width + p3.width + gap * 2 + 40
canvas = Image.new('RGB', (w, h + 40), (226, 232, 240))
canvas.paste(p1, (20, 20))
canvas.paste(p2, (20 + p1.width + gap, 20))
canvas.paste(p3, (20 + p1.width + gap + p2.width + gap, 20))
canvas.save(r'$outDir\preview_trung_bay_3_tam.png')
print('Saved stitched exhibition preview:', canvas.size)
"
