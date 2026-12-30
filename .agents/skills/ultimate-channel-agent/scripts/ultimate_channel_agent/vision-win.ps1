# Local bitmap processing. Input paths come exclusively from the thumbnail cache.
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.DataWriter,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Media.FaceAnalysis.FaceDetector,Windows.Media.FaceAnalysis,ContentType=WindowsRuntime]
$null=[Windows.Media.FaceAnalysis.DetectedFace,Windows.Media.FaceAnalysis,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1})[0]
function Wait-VisionResult($operation,$type) {
    $job=$asTask.MakeGenericMethod($type).Invoke($null,@($operation))
    if(!$job.Wait(12000)){throw 'Image timeout'}
    return $job.Result
}
$detector=$null
try {$detector=Wait-VisionResult ([Windows.Media.FaceAnalysis.FaceDetector]::CreateAsync()) ([Windows.Media.FaceAnalysis.FaceDetector])} catch {}
$engines=@{}
foreach($locale in 'en-US','fa-IR'){
    try {
        $engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($locale))
        if ($engine) {$engines[$locale]=$engine}
    } catch {}
}
foreach ($path in (ConvertFrom-Json -InputObject ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))))) {
    $out=@{faces=$null; pixels=$null; texts=@{}}
    $gray=$stream=$bitmap=$small=$source=$null
    try {
        $source=[Drawing.Bitmap]::new($path)
        $small=[Drawing.Bitmap]::new($source,96,54)
        $data=[byte[]]::new(96*54*3)
        $i=0
        for ($y=0;$y -lt 54;$y++){
            for ($x=0;$x -lt 96;$x++){
                $c=$small.GetPixel($x,$y)
                $data[$i++]=$c.R
                $data[$i++]=$c.G
                $data[$i++]=$c.B
            }
        }
        $out.pixels=[Convert]::ToBase64String($data)
        $stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
        $writer=[Windows.Storage.Streams.DataWriter]::new($stream)
        $writer.WriteBytes([IO.File]::ReadAllBytes($path))
        $null=Wait-VisionResult ($writer.StoreAsync()) ([uint32])
        $null=$writer.DetachStream()
        $writer.Dispose()
        $stream.Seek(0)
        $decoder=Wait-VisionResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap=Wait-VisionResult ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        if ($detector){
            try {
                $gray=[Windows.Graphics.Imaging.SoftwareBitmap]::Convert($bitmap,[Windows.Graphics.Imaging.BitmapPixelFormat]::Gray8)
                $faces=Wait-VisionResult ($detector.DetectFacesAsync($gray)) ([System.Collections.Generic.IList[Windows.Media.FaceAnalysis.DetectedFace]])
                $out.faces=@($faces | Where-Object {$_}).Count
            } catch {}
        }
        foreach($key in $engines.Keys){
            try {
                $result=Wait-VisionResult ($engines[$key].RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
                $out.texts[$key]=$result.Text
            } catch {}
        }
    } catch {} finally {
        foreach ($obj in $gray,$bitmap,$stream,$small,$source){if($obj){$obj.Dispose()}}
    }
    [Console]::WriteLine((ConvertTo-Json -InputObject $out -Compress))
}
