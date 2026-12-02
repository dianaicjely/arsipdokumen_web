param(
    [Parameter(Mandatory=$true)]
    [string]$ImagePath
)

try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    [Windows.Media.Ocr.OcrEngine,Windows.Foundation.Algorithms,ContentType=WindowsRuntime] | Out-Null
    [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null

    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { 
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' 
    } | Select-Object -First 1

    $resolved = (Resolve-Path -LiteralPath $ImagePath).Path
    $fileStream = [System.IO.File]::OpenRead($resolved)
    $memStream = New-Object System.IO.MemoryStream
    $fileStream.CopyTo($memStream)
    $fileStream.Close()
    $memStream.Position = 0

    $ras = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memStream)

    $decoderTask = [Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($ras)
    $decoder = ($asTask.MakeGenericMethod([Windows.Graphics.Imaging.BitmapDecoder]).Invoke($null, @($decoderTask))).GetAwaiter().GetResult()

    $bitmapTask = $decoder.GetSoftwareBitmapAsync()
    $softwareBitmap = ($asTask.MakeGenericMethod([Windows.Graphics.Imaging.SoftwareBitmap]).Invoke($null, @($bitmapTask))).GetAwaiter().GetResult()

    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if (-not $engine) {
        $firstLang = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Select-Object -First 1
        if ($firstLang) {
            $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($firstLang)
        }
    }

    if (-not $engine) {
        Write-Error "Engine OCR tidak tersedia."
        exit 1
    }

    $ocrTask = $engine.RecognizeAsync($softwareBitmap)
    $ocrResult = ($asTask.MakeGenericMethod([Windows.Media.Ocr.OcrResult]).Invoke($null, @($ocrTask))).GetAwaiter().GetResult()

    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    Write-Output $ocrResult.Text
}
catch {
    Write-Error $_.Exception.Message
    exit 1
}
