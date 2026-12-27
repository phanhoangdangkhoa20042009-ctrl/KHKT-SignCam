# Render each page of the scrubbed PDF to PNG (1920x1080) + 400% zoom crop for diacritics QA
# Uses built-in Windows WinRT Windows.Data.Pdf.PdfDocument (zero external dependencies)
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

$pdfPath = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\pdf\poster-dien-tu-4-trang.pdf'
$outDir  = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\electronic'

$sf = Await-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdfPath)) ([Windows.Storage.StorageFile])
$pdfDoc = Await-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($sf)) ([Windows.Data.Pdf.PdfDocument])
Write-Host "WinRT loaded PDF: $($pdfDoc.PageCount) pages"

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

for ($i = 0; $i -lt $pdfDoc.PageCount; $i++) {
    $outPng = Join-Path $outDir ("preview_page_{0}.png" -f ($i + 1))
    Render-Page $i 2560 $outPng
}

# Also render Page 1 at 400% scale (3840 px wide) and crop header/Vietnamese diacritics for 400% verification
$tmp400 = Join-Path $outDir '_tmp_p1_400.png'
Render-Page 0 3840 $tmp400
& 'c:\Users\ADMIN\Downloads\KHKT-SignCam\.venv\Scripts\python.exe' -c "
from PIL import Image
im = Image.open(r'$tmp400')
# Crop top-center title + banner + problem card area (400% clarity check)
crop = im.crop((400, 180, 2600, 1180))
crop.save(r'$outDir\preview_zoom400_diacritics.png')
print('Saved 400% zoom crop:', crop.size)
"
Remove-Item $tmp400 -Force
