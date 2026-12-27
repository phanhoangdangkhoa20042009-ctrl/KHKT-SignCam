# Export poster_dien_tu.pptx -> poster-dien-tu-4-trang.pdf via Microsoft PowerPoint COM
$ErrorActionPreference = 'Stop'
$pptxPath = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\electronic\poster_dien_tu.pptx'
$pdfPath  = 'c:\Users\ADMIN\Downloads\KHKT-SignCam\docs\poster\pdf\poster-dien-tu-4-trang.pdf'

$pp = New-Object -ComObject PowerPoint.Application
try {
    # Open(FileName, ReadOnly=0, Untitled=0, WithWindow=0)
    $pres = $pp.Presentations.Open($pptxPath, 0, 0, 0)
    try {
        # Clear all built-in document properties before export
        foreach ($propName in @('Author', 'Last Author', 'Company', 'Manager', 'Subject', 'Keywords', 'Comments', 'Category', 'Title')) {
            try { $pres.BuiltInDocumentProperties.Item($propName).Value = '' } catch {}
        }
        # 32 = ppSaveAsPDF (exports crisp vector PDF with embedded TrueType fonts)
        $pres.SaveAs($pdfPath, 32)
        Write-Host "Exported PDF: $pdfPath"
    } finally {
        $pres.Close()
    }
} finally {
    $pp.Quit()
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($pp) | Out-Null
    [GC]::Collect()
    [GC]::WaitForPendingFinalizers()
}
Get-Item $pdfPath | Select-Object FullName, Length
