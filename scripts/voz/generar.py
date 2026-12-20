#!/usr/bin/env python3
"""Genera los audios de las guías con voces abiertas y gratuitas (Chatterbox, Piper y Kokoro).

- Lee content/audio/manifiesto.json (lo arma `npm run audio:manifiesto`).
- Usa la configuración de scripts/voz/voces.json (se puede cambiar de voz sin tocar la app).
- Cada voz se guarda en content/audio/<guia>/<hash>/ (hash = configuración de la voz). La app usa la
  carpeta que dice content/audio/<guia>/index.json. Mientras una voz nueva se genera, la app sigue con
  la anterior; cuando la nueva está completa, index.json pasa a la nueva y se borra la vieja.
- Como Chatterbox es lento, el trabajo se reparte en partes que corren en paralelo en GitHub:
    --plan                        dice cuántas partes hacen falta (matriz para el flujo de GitHub)
    --guia G --parte i --partes N genera la parte i de la guía G en --salida (con límite de --minutos)
    --juntar DIR                  suma lo generado, actualiza index.json y borra lo viejo

Uso local: python scripts/voz/generar.py --guia chispa --parte 0 --partes 1 --limite 20
"""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile, urllib.request, wave
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
MODELOS = RAIZ / 'scripts' / 'voz' / '.modelos'
CFG = json.loads((RAIZ / 'scripts/voz/voces.json').read_text())
HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/'
KOKORO = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
LICENCIAS = {}


def bajar(url: str, destino: Path) -> Path:
    if not destino.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        print('  bajando', url, flush=True)
        urllib.request.urlretrieve(url, destino)
    return destino


def licencia_piper(modelo: str) -> str:
    carpeta = modelo.rsplit('/', 1)[0]
    card = bajar(HF + carpeta + '/MODEL_CARD', MODELOS / (modelo.replace('/', '_') + '.MODEL_CARD')).read_text(errors='ignore')
    m = re.search(r'[Ll]icen[sc]e[^:\n]*:?\s*\**\s*([^\n]+)', card)
    lic = (m.group(1) if m else 'desconocida').strip().strip('*').strip()
    LICENCIAS[modelo] = {'motor': 'piper', 'licencia': lic, 'tarjeta': card[:1500]}
    return lic


def permitida(lic: str) -> bool:
    l = lic.lower()
    if 'nc' in re.split(r'[^a-z]+', l) or 'non-commercial' in l or 'noncommercial' in l:
        return False
    return any(p in l for p in CFG['licenciasPermitidas'])


# ---------- Motores ----------
_cache = {}

def piper_wav(c: dict, texto: str, salida: Path):
    from piper import PiperVoice  # piper-tts
    modelo = c['modelo']
    if modelo not in _cache:
        onnx = bajar(HF + modelo + '.onnx', MODELOS / (Path(modelo).name + '.onnx'))
        bajar(HF + modelo + '.onnx.json', MODELOS / (Path(modelo).name + '.onnx.json'))
        _cache[modelo] = PiperVoice.load(str(onnx))
    voz = _cache[modelo]
    with wave.open(str(salida), 'wb') as w:
        try:
            from piper import SynthesisConfig  # piper-tts >= 1.3
            voz.synthesize_wav(texto, w, syn_config=SynthesisConfig(
                length_scale=c.get('velocidad', 1.0),
                noise_scale=c.get('variacion', 0.667),
                noise_w_scale=c.get('ritmo', 0.8),
            ))
        except ImportError:
            voz.synthesize(texto, w, length_scale=c.get('velocidad', 1.0), noise_scale=c.get('variacion', 0.667))


def kokoro_wav(c: dict, texto: str, salida: Path):
    import soundfile as sf
    from kokoro_onnx import Kokoro
    if 'kokoro' not in _cache:
        m = bajar(KOKORO + 'kokoro-v1.0.onnx', MODELOS / 'kokoro-v1.0.onnx')
        v = bajar(KOKORO + 'voices-v1.0.bin', MODELOS / 'voices-v1.0.bin')
        _cache['kokoro'] = Kokoro(str(m), str(v))
    # es-419: español latinoamericano (con seseo), no el de España.
    try:
        muestras, sr = _cache['kokoro'].create(texto, voice=c['voz'], speed=c.get('velocidad', 1.0), lang=c.get('idioma', 'es'))
    except Exception:
        muestras, sr = _cache['kokoro'].create(texto, voice=c['voz'], speed=c.get('velocidad', 1.0), lang='es')
    sf.write(str(salida), muestras, sr)


REFERENCIA = ('Hola, ¿cómo estás? Hoy vamos a jugar con los números. Vamos a sumar, a restar '
              'y a contar estrellitas. ¡Va a ser muy divertido!')


def referencia(c: dict) -> Path | None:
    """Voz de muestra (sintética y con licencia libre) que Chatterbox imita. None = voz propia."""
    r = c.get('referencia')
    if not r:
        return None
    destino = MODELOS / f"ref-{hashlib.sha1(json.dumps(r, sort_keys=True).encode()).hexdigest()[:10]}.wav"
    if not destino.exists():
        MODELOS.mkdir(parents=True, exist_ok=True)
        (piper_wav if r['motor'] == 'piper' else kokoro_wav)(r, REFERENCIA, destino)
    return destino


def chatterbox_wav(c: dict, texto: str, salida: Path):
    import torch
    import torchaudio as ta
    if 'chatterbox' not in _cache:
        torch.set_num_threads(max(1, os.cpu_count() or 4))
        carga = torch.load
        torch.load = lambda *a, **k: carga(*a, **{**k, 'map_location': 'cpu'})  # pesos guardados en GPU
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS
        _cache['chatterbox'] = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
        LICENCIAS['chatterbox-multilingual'] = {'motor': 'chatterbox', 'licencia': 'MIT', 'fuente': 'ResembleAI/chatterbox'}
    m = _cache['chatterbox']
    kw = {'language_id': 'es', 'exaggeration': c.get('exageracion', 0.5), 'cfg_weight': c.get('cfg', 0.5)}
    ref = referencia(c)
    if ref:
        kw['audio_prompt_path'] = str(ref)
    # Con textos muy cortos a veces "sigue hablando": si dura demasiado, se prueba de nuevo.
    maximo = 1.6 + 0.11 * len(texto)
    for intento in range(3):
        torch.manual_seed(1234 + intento)
        w = m.generate(texto, **kw)
        if w.shape[-1] / m.sr <= maximo or intento == 2:
            break
    ta.save(str(salida), w, m.sr)


def a_mp3(wav: Path, mp3: Path, semitonos: float):
    f = CFG['mp3']['frecuencia']
    filtros = []
    if abs(semitonos) > 0.01:
        # Cambia el tono SIN cambiar el timbre (formantes preservados): antes se usaba
        # asetrate, que suena a "voz de ardilla" y muy robótica.
        k = 2 ** (semitonos / 12)
        filtros.append(f'rubberband=pitch={k:.5f}:formant=preserved:transients=smooth:window=standard')
    # Un poco más cálida y pareja: saca graves inútiles y empareja el volumen entre pedacitos.
    filtros += CFG['mp3'].get('filtros', [])
    # Recorta el silencio del principio y del final (sin tocar las pausas del medio).
    recorte = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03'
    filtros += [recorte, 'areverse', recorte, 'areverse']
    filtros.append(f"apad=pad_dur={CFG['mp3'].get('colaSegundos', 0.02)}")
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav), '-ar', str(f), '-af', ','.join(filtros), '-ac', '1', '-b:a', CFG['mp3']['bitrate'], str(mp3)], check=True)


def texto_para_voz(clave: str, texto: str) -> str:
    """Los pedacitos que van en el medio de una frase (números y textos sin punto final) se leen
    con una coma al final: así la voz no "cierra" la frase y al unirlos suena de corrido."""
    t = texto.strip()
    if clave.startswith(('n-', 'm-')) or not t.endswith(('.', '?', '!', '…', ':')):
        return t + ','
    return t


def decir(c: dict, texto: str, mp3: Path):
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'a.wav'
        {'piper': piper_wav, 'kokoro': kokoro_wav, 'chatterbox': chatterbox_wav}[c['motor']](c, texto, wav)
        a_mp3(wav, mp3, c.get('semitonos', 0))


def elegir(candidatas: list) -> dict:
    for c in candidatas:
        try:
            lic = licencia_piper(c['modelo']) if c['motor'] == 'piper' else 'MIT' if c['motor'] == 'chatterbox' else 'Apache-2.0'
            if c['motor'] == 'kokoro':
                LICENCIAS['kokoro-v1.0'] = {'motor': 'kokoro', 'licencia': 'Apache-2.0', 'fuente': 'hexgrad/Kokoro-82M y thewh1teagle/kokoro-onnx'}
            if permitida(lic):
                return c
            print(f'  descartada {c.get("modelo") or c.get("voz")}: licencia "{lic}" no permite uso comercial')
        except Exception as e:  # sin red o modelo inexistente: se prueba la siguiente
            print('  no se pudo usar', c, e)
    raise SystemExit('Ninguna voz candidata tiene licencia válida')


# Cambiar este número obliga a regenerar todos los audios (por ejemplo, si cambia cómo se procesan).
VERSION_PROCESO = 3


def hash_cfg(c: dict) -> str:
    return hashlib.sha1(json.dumps({**c, 'mp3': CFG['mp3'], 'proceso': VERSION_PROCESO}, sort_keys=True).encode()).hexdigest()[:12]


AUDIO = RAIZ / 'content' / 'audio'

NOMBRE_LETRA = {'a': 'a', 'b': 'be', 'c': 'ce', 'd': 'de', 'e': 'e', 'f': 'efe', 'g': 'ge', 'h': 'hache', 'i': 'i', 'j': 'jota', 'k': 'ca',
                'l': 'ele', 'm': 'eme', 'n': 'ene', 'ñ': 'eñe', 'o': 'o', 'p': 'pe', 'q': 'cu', 'r': 'erre', 's': 'ese', 't': 'te', 'u': 'u',
                'v': 'uve', 'w': 'doble uve', 'x': 'equis', 'y': 'ye', 'z': 'zeta', 'í': 'i', 'é': 'e', 'á': 'a', 'ó': 'o', 'ú': 'u'}


def manifiesto() -> dict:
    return json.loads((AUDIO / 'manifiesto.json').read_text())['claves']


def voz_de(guia: str) -> dict:
    # Una sola candidata por guía: si no se puede usar, falla (nunca mezcla voces en una carpeta).
    return elegir(CFG['guias'][guia]['candidatas'])


def faltantes(guia: str, c: dict, man: dict) -> list:
    carpeta = AUDIO / guia / hash_cfg(c)
    hechos = {f.stem for f in carpeta.glob('*.mp3')} if carpeta.exists() else set()
    return sorted(k for k in man if k not in hechos)


def plan():
    """Matriz de partes para GitHub: ~CLAVES_POR_PARTE audios faltantes por parte."""
    man = manifiesto()
    matriz = []
    for guia in CFG['guias']:
        c = voz_de(guia)
        n = len(faltantes(guia, c, man))
        por_parte = CFG.get('clavesPorParte', {}).get(c['motor'], 100000)
        partes = min(CFG.get('maximoPartes', 12), max(1, -(-n // por_parte))) if n else 0
        print(f'{guia}: faltan {n} audios con {c["motor"]} -> {partes} partes', file=sys.stderr)
        matriz += [{'guia': guia, 'parte': i, 'partes': partes} for i in range(partes)]
    print(json.dumps({'include': matriz}))


def generar_parte(guia: str, parte: int, partes: int, salida: Path, minutos: float, limite: int):
    import time
    fin = time.time() + minutos * 60 if minutos else None
    man = manifiesto()
    c = voz_de(guia)
    h = hash_cfg(c)
    lista = [k for i, k in enumerate(faltantes(guia, c, man)) if i % partes == parte]
    destino = salida / guia / h
    destino.mkdir(parents=True, exist_ok=True)
    print(f'{guia} parte {parte + 1}/{partes}: {len(lista)} audios con {c["motor"]}', flush=True)
    hechos = 0
    errores = 0
    for clave in lista:
        try:
            decir_con_respaldo(c, clave, man[clave], destino / f'{clave}.mp3')
        except Exception as e:
            print('  error con', clave, man[clave], e, flush=True)
            errores += 1
            if errores >= 5 and hechos == 0:
                raise SystemExit('Los primeros audios fallaron todos: se corta para no gastar horas sin generar nada.')
            continue
        hechos += 1
        if hechos % 50 == 0:
            print(f'  {hechos}/{len(lista)}', flush=True)
        if (limite and hechos >= limite) or (fin and time.time() > fin):
            print('  se terminó el tiempo de esta parte; sigue en la próxima corrida', flush=True)
            break
    guardar_licencias({guia: c})


def decir_con_respaldo(c: dict, clave: str, texto: str, mp3: Path):
    """Chatterbox no puede decir palabras muy cortas ("El", "Si", "g"): se prueban variantes y,
    si ninguna sale, se usa la voz de respaldo (la de referencia, o Kokoro) solo para ese pedacito."""
    t = texto_para_voz(clave, texto)
    letra = re.sub(r'[^a-záéíóúñ]', '', texto.strip().lower())
    variantes = [t]
    if len(letra) == 1:
        variantes.append(NOMBRE_LETRA.get(letra, letra) + ',')
    base = t.rstrip(',.;:!? ')
    variantes += [base + '...', '¡' + base + '!', base + '.']
    ultimo = None
    for v in variantes:
        try:
            decir(c, v, mp3)
            return
        except Exception as e:
            ultimo = e
    if c.get('motor') != 'chatterbox':
        raise ultimo
    respaldo = dict(c.get('referencia') or c.get('respaldo') or {'motor': 'kokoro', 'voz': 'ef_dora', 'velocidad': 1.0})
    respaldo.setdefault('semitonos', c.get('semitonos', 0))
    print('  respaldo para', clave, repr(texto), flush=True)
    decir(respaldo, variantes[1] if len(letra) == 1 else t, mp3)


def juntar(origen: Path | None):
    """Copia lo generado, y para cada guía con su voz completa: la activa y borra la anterior."""
    import shutil
    man = manifiesto()
    falta_algo = False
    for guia in CFG['guias']:
        c = voz_de(guia)
        h = hash_cfg(c)
        carpeta = AUDIO / guia
        nueva = carpeta / h
        nueva.mkdir(parents=True, exist_ok=True)
        if origen and (origen / guia / h).exists():
            for f in (origen / guia / h).glob('*.mp3'):
                shutil.copy2(f, nueva / f.name)
        # Lo que ya no se usa, afuera.
        for f in nueva.glob('*.mp3'):
            if f.stem not in man:
                f.unlink()
        hechas = sorted(f.stem for f in nueva.glob('*.mp3'))
        idx_path = carpeta / 'index.json'
        previo = json.loads(idx_path.read_text()) if idx_path.exists() else {}
        completa = len(hechas) == len(man)
        falta_algo |= not completa
        print(f'{guia}: {len(hechas)}/{len(man)} audios con la voz {h}', flush=True)
        if completa or previo.get('hash') == h or not previo:
            # Voz nueva completa (o la misma voz con frases nuevas): pasa a usarse.
            idx_path.write_text(json.dumps({'voz': c, 'hash': h, 'carpeta': h, 'claves': hechas}, ensure_ascii=False) + '\n')
        if completa:
            for f in carpeta.glob('*.mp3'):
                f.unlink()
            for d in carpeta.iterdir():
                if d.is_dir() and d.name != h:
                    shutil.rmtree(d)
    guardar_licencias({g: voz_de(g) for g in CFG['guias']})
    if falta_algo:
        (RAIZ / '.faltan-voces').write_text('si')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--plan', action='store_true')
    ap.add_argument('--guia')
    ap.add_argument('--parte', type=int, default=0)
    ap.add_argument('--partes', type=int, default=1)
    ap.add_argument('--salida', type=Path, default=Path('voces-generadas'))
    ap.add_argument('--juntar', type=Path, nargs='?', const=Path(''), default=None)
    ap.add_argument('--limite', type=int, default=0)
    # Para no pasarse del tiempo de GitHub: cada parte guarda lo hecho y el resto sigue después.
    ap.add_argument('--minutos', type=float, default=float(os.environ.get('MINUTOS_VOZ', 0)))
    args = ap.parse_args()
    MODELOS.mkdir(parents=True, exist_ok=True)
    if args.plan:
        return plan()
    if args.juntar is not None:
        return juntar(args.juntar if str(args.juntar) else None)
    if args.guia:
        return generar_parte(args.guia, args.parte, args.partes, args.salida, args.minutos, args.limite)
    ap.error('Indicá --plan, --juntar o --guia')


def guardar_licencias(elegidas: dict):
    (RAIZ / 'docs' / 'voces-licencias.json').write_text(json.dumps({'elegidas': elegidas, 'verificadas': LICENCIAS}, ensure_ascii=False, indent=1) + '\n')


if __name__ == '__main__':
    main()
