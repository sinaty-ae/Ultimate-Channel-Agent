# Input is the names and roles of the built-in English panel buttons from the
# synthetic browser fixture. Exercise a local voice in memory without speakers.
$ErrorActionPreference = 'Stop'
$labels = [Console]::In.ReadToEnd() | ConvertFrom-Json
if ($labels.Count -ne 14) { throw 'Expected fourteen English panel names' }
Add-Type -AssemblyName System.Speech
$reader = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    $voice = $reader.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name.StartsWith("en-") } | Select-Object -First 1
    if (-not $voice) { throw 'Offline English voice required' }
    $reader.SelectVoice($voice.VoiceInfo.Name)
    $success = 0
    foreach ($line in $labels) {
        if ($line.Length -gt 140 -or $line -notmatch '^button .+ selected$') { throw 'Unexpected label' }
        $memory = [System.IO.MemoryStream]::new()
        try {
            $reader.SetOutputToWaveStream($memory)
            $reader.Speak([string]$line)
            $reader.SetOutputToNull()
            $audio = $memory.ToArray()
            if ($audio.Length -lt 4096 -or [Text.Encoding]::ASCII.GetString($audio,0,4) -ne 'RIFF') { throw 'Missing speech' }
            $audible = $false
            for ($offset=1024;$offset -lt $audio.Length-2;$offset+=2) {
                if ([Math]::Abs([int][BitConverter]::ToInt16($audio,$offset)) -gt 100) { $audible=$true;break }
            }
            if (-not $audible) { throw 'Empty voice signal' }
            $success++
        } finally { $memory.Dispose() }
    }
    Write-Output "PASS $success native Windows voice samples from Chrome accessibility tree. No speaker playback."
} finally { $reader.Dispose() }
