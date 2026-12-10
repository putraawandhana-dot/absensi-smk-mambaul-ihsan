$ErrorActionPreference = 'Stop'
$manifestPath = Join-Path $PSScriptRoot '..\android\app\src\main\AndroidManifest.xml'
$manifestPath = [System.IO.Path]::GetFullPath($manifestPath)

if (-not (Test-Path $manifestPath)) {
    Write-Error "AndroidManifest.xml tidak ditemukan: $manifestPath"
    exit 1
}

$content = Get-Content -LiteralPath $manifestPath -Raw
if ($content -notmatch 'android\.permission\.CAMERA') {
    $manifestTag = [regex]::Match($content, '<manifest\b[^>]*>').Value
    if ([string]::IsNullOrWhiteSpace($manifestTag)) {
        Write-Error 'Tag manifest tidak ditemukan.'
        exit 1
    }
    $insert = "$manifestTag`r`n    <uses-permission android:name=`"android.permission.CAMERA`" />`r`n    <uses-feature android:name=`"android.hardware.camera.any`" android:required=`"false`" />"
    $content = $content.Replace($manifestTag, $insert)
    Set-Content -LiteralPath $manifestPath -Value $content -Encoding UTF8 -NoNewline
    Write-Host 'Izin kamera ditambahkan.'
} else {
    Write-Host 'Izin kamera sudah ada.'
}
