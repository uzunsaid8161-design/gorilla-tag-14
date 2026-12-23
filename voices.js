// Erzeugt die Sprachdateien der Bots auf dem PC. Vorhandene Dateien bleiben (eigene Aufnahmen möglich).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { LINES } from './public/js/lines.js';

const run = promisify(execFile);
const out = fileURLToPath(new URL('./public/stimmen/', import.meta.url));

// Windows: eingebaute deutsche Stimme
const PS = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = $s.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'de-*' } | Select-Object -First 1
if (-not $v) { throw 'Keine deutsche Stimme installiert' }
$s.SelectVoice($v.VoiceInfo.Name)
$jobs = Get-Content -Raw -Encoding UTF8 $env:BT_JOBS | ConvertFrom-Json
foreach ($j in $jobs) { $s.SetOutputToWaveFile($j.file); $s.Speak($j.text) }
$s.Dispose()
`;

export async function makeVoices() {
  fs.mkdirSync(out, { recursive: true });
  const jobs = Object.entries(LINES).flatMap(([kind, list]) => list.map((text, i) => ({ file: path.join(out, `${kind}-${i}.wav`), text: text.toLowerCase() })))
    .filter(j => !fs.existsSync(j.file));
  if (!jobs.length) return console.log('Stimmen: bereit');
  console.log(`Stimmen: erzeuge ${jobs.length} Sätze…`);
  try {
    if (process.platform === 'win32') {
      const list = path.join(os.tmpdir(), 'banana-tag-stimmen.json');
      fs.writeFileSync(list, JSON.stringify(jobs));
      await run('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(PS, 'utf16le').toString('base64')], { env: { ...process.env, BT_JOBS: list } });
    } else for (const j of jobs) {
      if (process.platform === 'darwin') await run('say', ['-v', 'Anna', '-o', j.file, '--data-format=LEI16@22050', j.text]);
      else await run('espeak-ng', ['-v', 'de', '-w', j.file, j.text]);
    }
    console.log('Stimmen: bereit');
  } catch (e) {
    console.warn('Stimmen konnten nicht erzeugt werden (die Bots brabbeln dann nur):', String(e.stderr || e.message).slice(0, 400));
  }
}
