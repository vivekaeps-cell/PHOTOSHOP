[CmdletBinding()]
param([string]$Version, [switch]$CheckOnly, [switch]$SelfTest)
$ErrorActionPreference = 'Stop'

# Photoshop 2027 Crop Presets.psp descriptor format, verified against native entries.
# No source/backup settings file is required. Unknown formats fail without writing.
function U32([uint32]$n) { $b=[BitConverter]::GetBytes($n); [Array]::Reverse($b); return ,$b }
function F64([double]$n) { $b=[BitConverter]::GetBytes($n); [Array]::Reverse($b); return ,$b }
function Raw([string]$s) { return ,([Text.Encoding]::ASCII.GetBytes($s)) }
function ID([string]$s) { if($s.Length -eq 4){ return ,([byte[]]((U32 0)+(Raw $s))) }; return ,([byte[]]((U32 $s.Length)+(Raw $s))) }
function Uni([string]$s) { return ,([byte[]]((U32 ($s.Length+1))+[Text.Encoding]::BigEndianUnicode.GetBytes($s+[char]0))) }
function Item([string]$key,[string]$type,[byte[]]$data) { return ,([byte[]]((ID $key)+(Raw $type)+$data)) }
function Header([uint32]$count) { return ,([byte[]]((U32 16)+(Uni '')+(ID 'null')+(U32 1)+(ID 'cropPresets')+(Raw 'VlLs')+(U32 $count))) }
function Entry($p) {
    return ,([byte[]]((Raw 'Objc')+(Uni '')+(ID 'null')+(U32 10)+
        (Item 'cropAspectRatioModeKey' 'enum' ((ID 'cropAspectRatioModeClass')+(ID 'targetSize')))+
        (Item 'aspectWidth' 'doub' (F64 0))+(Item 'aspectHeight' 'doub' (F64 0))+
        (Item 'CrWV' 'doub' (F64 $p.W))+(Item 'CrWS' 'long' (U32 $p.Unit))+
        (Item 'CrHV' 'doub' (F64 $p.H))+(Item 'CrHS' 'long' (U32 $p.Unit))+
        (Item 'CrRV' 'long' (U32 ($p.PPI*65536)))+(Item 'CrRS' 'long' (U32 1))+
        (Item 'Nm  ' 'TEXT' (Uni $p.Name))))
}
$wanted=@(
    @{Name='ID Card Crop'; W=85.6; H=54; Unit=3; PPI=300},
    @{Name='PAN Card Photo Crop'; W=213; H=213; Unit=0; PPI=300},
    @{Name='PAN Card Signature Crop'; W=400; H=200; Unit=0; PPI=600},
    @{Name='Passport Photo'; W=3.5; H=4.5; Unit=2; PPI=300}
)

# Parse the existing descriptor, retaining each original object's bytes unchanged.
function Take([int]$n) {
    if($n -lt 0 -or $n -gt ($script:data.Length-$script:pos)){throw 'Truncated or unsupported Crop Presets file.'}
    $b=[byte[]]::new($n); [Array]::Copy($script:data,$script:pos,$b,0,$n); $script:pos+=$n; return ,$b
}
function ReadU { $b=Take 4; [Array]::Reverse($b); return [BitConverter]::ToUInt32($b,0) }
function ReadD { $b=Take 8; [Array]::Reverse($b); return [BitConverter]::ToDouble($b,0) }
function ReadA([int]$n) { return [Text.Encoding]::ASCII.GetString((Take $n)) }
function ReadID { $n=ReadU; if($n -eq 0){$n=4}; return ReadA $n }
function ReadUni { $n=ReadU; if($n -gt 100000){throw 'Invalid descriptor text.'}; $s=[Text.Encoding]::BigEndianUnicode.GetString((Take ($n*2))); return $s.TrimEnd([char]0) }
function ReadEntries([byte[]]$bytes) {
    $script:data=$bytes; $script:pos=0
    if((ReadU) -ne 16 -or (ReadUni) -ne '' -or (ReadID) -ne 'null' -or (ReadU) -ne 1 -or (ReadID) -ne 'cropPresets' -or (ReadA 4) -ne 'VlLs'){throw 'Unexpected crop preset format. No changes made.'}
    $count=ReadU; if($count -gt 10000){throw 'Invalid preset count.'}
    for($i=0;$i -lt $count;$i++){
        $start=$script:pos
        if((ReadA 4) -ne 'Objc' -or (ReadUni) -ne '' -or (ReadID) -ne 'null'){throw 'Unsupported preset object.'}
        $fields=ReadU; if($fields -gt 1000){throw 'Invalid preset object.'}; $map=@{}
        for($j=0;$j -lt $fields;$j++){
            $k=ReadID; $t=ReadA 4
            switch -CaseSensitive ($t) {
                'enum' { $null=ReadID; $map[$k]=ReadID }
                'doub' { $map[$k]=ReadD }
                'long' { $map[$k]=ReadU }
                'TEXT' { $map[$k]=ReadUni }
                'bool' { $map[$k]=(Take 1)[0] }
                default { throw "Unknown field type $t; no changes made." }
            }
        }
        if(-not $map.ContainsKey('Nm  ')){throw 'Preset has no name.'}
        $raw=[byte[]]::new($script:pos-$start); [Array]::Copy($bytes,$start,$raw,0,$raw.Length)
        [pscustomobject]@{Name=$map['Nm  '];Fields=$map;Raw=$raw}
    }
    if($script:pos -ne $bytes.Length){throw 'Unexpected trailing data; no changes made.'}
}
function Matches($e,$p) {
    $m=$e.Fields
    return ($m['cropAspectRatioModeKey'] -eq 'targetSize' -and $m['CrWV'] -eq $p.W -and $m['CrHV'] -eq $p.H -and $m['CrWS'] -eq $p.Unit -and $m['CrHS'] -eq $p.Unit -and $m['CrRV'] -eq ($p.PPI*65536) -and $m['CrRS'] -eq 1)
}
function Plan([byte[]]$bytes) {
    $existing=@(ReadEntries $bytes); $new=@(); $statuses=@()
    foreach($p in $wanted){
        $same=@($existing | Where-Object {$_.Name -ieq $p.Name})
        if($same.Count -gt 1){throw "Multiple existing presets named '$($p.Name)'; no changes made."}
        if($same.Count -eq 1){
            if($same[0].Name -cne $p.Name -or -not (Matches $same[0] $p)){throw "Existing preset '$($p.Name)' differs; no changes made."}
            $statuses+="Already correct: $($p.Name)"
        }else{$new+=,$(Entry $p); $statuses+="Missing: $($p.Name)"}
    }
    $stream=[IO.MemoryStream]::new(); $header=Header ($existing.Count+$new.Count); $stream.Write($header,0,$header.Length)
    foreach($e in $existing){$stream.Write($e.Raw,0,$e.Raw.Length)}
    foreach($b in $new){$stream.Write($b,0,$b.Length)}
    $out=$stream.ToArray();$stream.Dispose()
    $verified=@(ReadEntries $out)
    foreach($p in $wanted){$v=@($verified|Where-Object Name -CEQ $p.Name);if($v.Count -ne 1 -or -not (Matches $v[0] $p)){throw 'Internal verification failed.'}}
    [pscustomobject]@{Bytes=$out;Added=$new.Count;Statuses=$statuses}
}

if($SelfTest){
    $empty=Header 0; $first=Plan $empty; $again=Plan $first.Bytes
    if($first.Added -ne 4 -or $again.Added -ne 0 -or [Convert]::ToBase64String($first.Bytes) -ne [Convert]::ToBase64String($again.Bytes)){throw 'Self-test failed.'}
    $extra=@{Name='Unrelated Existing Preset';W=42;H=99;Unit=0;PPI=72}; $extraBytes=Entry $extra
    $mixed=Plan ([byte[]]((Header 1)+$extraBytes)); $entries=@(ReadEntries $mixed.Bytes)
    if($entries.Count -ne 5 -or [Convert]::ToBase64String($entries[0].Raw) -ne [Convert]::ToBase64String($extraBytes)){throw 'Preservation test failed.'}
    Write-Host 'PASS: creates four, prevents duplicates, preserves unrelated preset bytes.'; return
}

$adobe=Join-Path $env:APPDATA 'Adobe'
if(-not $Version){
    $versions=@(Get-ChildItem -LiteralPath $adobe -Directory | Where-Object {$_.Name -match '^Adobe Photoshop \d{4}$'} | Sort-Object Name -Descending)
    if(!$versions.Count){throw 'Open Photoshop once, then close it and retry.'}
    $Version=$versions[0].Name -replace '^Adobe Photoshop ',''
}
if($Version -notmatch '^\d{4}$'){throw 'Version must be a four-digit year.'}
$app="Adobe Photoshop $Version"; $folder=Join-Path (Join-Path $adobe $app) "$app Settings"
if(-not (Test-Path -LiteralPath $folder -PathType Container)){throw 'Open Photoshop once, then close it normally and retry.'}
$file=Join-Path $folder 'Crop Presets.psp'
if(-not $CheckOnly -and (Get-Process -Name Photoshop -ErrorAction SilentlyContinue)){throw 'Close Photoshop normally before running this installer.'}
$exists=Test-Path -LiteralPath $file -PathType Leaf
$original=if($exists){,[IO.File]::ReadAllBytes($file)}else{, (Header 0)}
$plan=Plan $original
$plan.Statuses | Write-Host
if($CheckOnly){Write-Host "Check only: $($plan.Added) preset(s) would be added. No files changed.";return}
if($plan.Added -eq 0){Write-Host 'All four presets already installed. Nothing changed.';return}
# Re-check the file and application before committing. The only write is this one descriptor file.
if(Get-Process -Name Photoshop -ErrorAction SilentlyContinue){throw 'Photoshop started during the check. No changes made.'}
if($exists){if([Convert]::ToBase64String([IO.File]::ReadAllBytes($file)) -ne [Convert]::ToBase64String($original)){throw 'File changed during the check; retry.'}}
elseif(Test-Path -LiteralPath $file){throw 'File appeared during the check; retry.'}
$temp=Join-Path $folder ('Crop Presets.'+[Guid]::NewGuid().ToString('N')+'.tmp')
try{
    [IO.File]::WriteAllBytes($temp,$plan.Bytes)
    if($exists){[IO.File]::Replace($temp,$file,[NullString]::Value)}else{[IO.File]::Move($temp,$file)}
    $readback=Plan ([IO.File]::ReadAllBytes($file)); if($readback.Added -ne 0){throw 'Read-back verification failed.'}
    Write-Host "Installed and verified $($plan.Added) missing native preset(s). Open Photoshop."
}finally{if(Test-Path -LiteralPath $temp){[IO.File]::Delete($temp)}}
