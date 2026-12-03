import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Sparkles, Ticket, X } from 'lucide-react';
import { API, DIAS, SALAS, hora, salaPorId } from '../lib/dominio';
import type { Catalogo, Funcion, ResultadoVentaReal } from '../lib/dominio';

type Props = {
  catalogo: Catalogo;
  funciones: Funcion[];
  diaInicial: number;
  funcionInicial?: Funcion | null;
  cerrar: () => void;
  alRegistrar: (resultado: ResultadoVentaReal, seleccion: { peliculaId: string; sala: string; dia: number; inicio: number }) => void;
};

const INICIOS = Array.from({ length: 25 }, (_, i) => 600 + i * 30);

export function ModalRegistrarVenta({ catalogo, funciones, diaInicial, funcionInicial, cerrar, alRegistrar }: Props) {
  const inicial = funcionInicial ?? funciones.find((f) => f.dia === diaInicial) ?? funciones[0] ?? null;

  const [modoCartelera, setModoCartelera] = useState<boolean>(funciones.length > 0);
  const [indiceFuncion, setIndiceFuncion] = useState<number>(() => {
    if (!inicial) return 0;
    const idx = funciones.findIndex((f) => f.pelicula.id === inicial.pelicula.id && f.sala === inicial.sala && f.dia === inicial.dia && f.inicio === inicial.inicio);
    return idx >= 0 ? idx : 0;
  });

  const [peliculaId, setPeliculaId] = useState(inicial?.pelicula.id ?? catalogo[3]?.id ?? 'P04');
  const [sala, setSala] = useState(inicial?.sala ?? 'S6');
  const [dia, setDia] = useState(inicial?.dia ?? diaInicial);
  const [inicio, setInicio] = useState(inicial?.inicio ?? 1020);

  const capacidad = useMemo(() => salaPorId(sala)?.capacidad ?? 100, [sala]);
  const [espectadores, setEspectadores] = useState<number>(() => Math.min(capacidad, Math.round(capacidad * 0.9)));
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoVentaReal | null>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [cerrar]);

  useEffect(() => {
    if (!modoCartelera || !funciones[indiceFuncion]) return;
    const f = funciones[indiceFuncion];
    setPeliculaId(f.pelicula.id);
    setSala(f.sala);
    setDia(f.dia);
    setInicio(f.inicio);
    const cap = salaPorId(f.sala)?.capacidad ?? 100;
    setEspectadores((prev) => Math.min(cap, prev));
  }, [modoCartelera, indiceFuncion, funciones]);

  useEffect(() => {
    setEspectadores((prev) => Math.max(0, Math.min(capacidad, prev)));
  }, [capacidad]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        pelicula_id: peliculaId,
        sala,
        dia: String(dia),
        inicio: String(inicio),
        espectadores: String(espectadores),
      });
      const r = await fetch(`${API}/api/registrar-venta?${qs.toString()}`, { method: 'POST' });
      const datos = await r.json();
      if (!r.ok) throw new Error(datos.detail ?? `HTTP ${r.status}`);
      setResultado(datos as ResultadoVentaReal);
      alRegistrar(datos as ResultadoVentaReal, { peliculaId, sala, dia, inicio });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo conectar con la API en localhost:8000');
    } finally {
      setEnviando(false);
    }
  }

  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

  return (
    <div className="modal-fondo" onClick={cerrar}>
      <div className="modal modal-venta" role="dialog" aria-modal="true" aria-label="Registrar venta real" onClick={(e) => e.stopPropagation()}>
        <form className="formulario" onSubmit={enviar}>
          <div className="modal-cabecera">
            <div>
              <span className="antetitulo">APRENDIZAJE EN LÍNEA · RED BAYESIANA</span>
              <h2>REGISTRAR VENTA DE TAQUILLA</h2>
            </div>
            <button type="button" className="btn-icono" onClick={cerrar} aria-label="Cerrar"><X size={18} /></button>
          </div>

          {funciones.length > 0 && (
            <div className="filtros-pildoras">
              <button type="button" className={modoCartelera ? 'activo' : ''} onClick={() => setModoCartelera(true)}>Función de la cartelera activa</button>
              <button type="button" className={!modoCartelera ? 'activo' : ''} onClick={() => setModoCartelera(false)}>Selección libre</button>
            </div>
          )}

          {modoCartelera && funciones.length > 0 ? (
            <label>
              Función proyectada ({funciones.length} en cartelera)
              <select value={indiceFuncion} onChange={(e) => setIndiceFuncion(Number(e.target.value))}>
                {funciones.map((f, idx) => (
                  <option key={`${f.pelicula.id}-${f.sala}-${f.dia}-${f.inicio}-${idx}`} value={idx}>
                    {DIAS[f.dia]} {hora(f.inicio)} · {f.sala} ({salaPorId(f.sala)?.capacidad} butacas) — {f.pelicula.titulo}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="formulario-grilla">
              <label>
                Película
                <select value={peliculaId} onChange={(e) => setPeliculaId(e.target.value)}>
                  {catalogo.map((p) => <option key={p.id} value={p.id}>{p.id} · {p.titulo}</option>)}
                </select>
              </label>
              <label>
                Sala
                <select value={sala} onChange={(e) => setSala(e.target.value)}>
                  {SALAS.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.capacidad} butacas ({s.formatos.join('/')})</option>)}
                </select>
              </label>
              <label>
                Día
                <select value={dia} onChange={(e) => setDia(Number(e.target.value))}>
                  {DIAS.map((nombre, d) => <option key={nombre} value={d}>{nombre}</option>)}
                </select>
              </label>
              <label>
                Horario de inicio
                <select value={inicio} onChange={(e) => setInicio(Number(e.target.value))}>
                  {INICIOS.map((m) => <option key={m} value={m}>{hora(m)}</option>)}
                </select>
              </label>
            </div>
          )}

          <div className="venta-aforo">
            <label>
              Boletos reales vendidos en boletería (capacidad de {sala}: {capacidad} butacas)
              <input
                type="number"
                min={0}
                max={capacidad}
                value={espectadores}
                onChange={(e) => setEspectadores(Number(e.target.value))}
                required
              />
            </label>
            <div className="chips-rapidos">
              <button type="button" className="btn-contorno btn-chico" onClick={() => setEspectadores(Math.round(capacidad * 0.95))}>Sala llena (95%)</button>
              <button type="button" className="btn-contorno btn-chico" onClick={() => setEspectadores(Math.round(capacidad * 0.50))}>Media sala (50%)</button>
              <button type="button" className="btn-contorno btn-chico" onClick={() => setEspectadores(Math.round(capacidad * 0.08))}>Sala baja (8%)</button>
            </div>
          </div>

          {error && <p className="aviso-edad">{error}</p>}

          <button type="submit" className="btn-dorado ancho" disabled={enviando}>
            <Ticket size={16} /> {enviando ? 'Actualizando Red Bayesiana…' : 'REGISTRAR VENTA Y ACTUALIZAR MODELO'}
          </button>

          {resultado && (
            <div className="resultado-aprendizaje">
              <div className="resultado-cabecera">
                <span><Sparkles size={15} /> Aprendizaje aplicado ({resultado.pelicula} · {resultado.sala})</span>
                <b className={`badge-clase clase-${resultado.clase_aprendida}`}>
                  Ocupación {(resultado.ocupacion_real * 100).toFixed(1)}% → Clase {resultado.clase_aprendida.toUpperCase()}
                </b>
              </div>

              <div className="comparativa-rb">
                <div className="columna-rb">
                  <small>ANTES DE LA VENTA</small>
                  <div className="barra-prob">
                    <i className="prob-0" style={{ width: `${resultado.antes.baja * 100}%` }} />
                    <i className="prob-1" style={{ width: `${resultado.antes.media * 100}%` }} />
                    <i className="prob-2" style={{ width: `${resultado.antes.alta * 100}%` }} />
                  </div>
                  <p>Baja: <b>{pct(resultado.antes.baja)}</b> · Media: <b>{pct(resultado.antes.media)}</b> · Alta: <b>{pct(resultado.antes.alta)}</b></p>
                  <p className="esp-linea">Esperados: <b>{resultado.antes.espectadores_esperados} esp.</b></p>
                </div>

                <div className="columna-rb destacada">
                  <small>DESPUÉS DE APRENDER</small>
                  <div className="barra-prob">
                    <i className="prob-0" style={{ width: `${resultado.despues.baja * 100}%` }} />
                    <i className="prob-1" style={{ width: `${resultado.despues.media * 100}%` }} />
                    <i className="prob-2" style={{ width: `${resultado.despues.alta * 100}%` }} />
                  </div>
                  <p>Baja: <b>{pct(resultado.despues.baja)}</b> · Media: <b>{pct(resultado.despues.media)}</b> · Alta: <b>{pct(resultado.despues.alta)}</b></p>
                  <p className="esp-linea">Esperados: <b>{resultado.despues.espectadores_esperados} esp.</b></p>
                </div>
              </div>

              <p className="nota-persistencia">
                Modelo persistido en <code>storage/modelo_rb.npy</code> · Conteos acumulados: <b>{resultado.total_conteos.toLocaleString('es-BO')}</b>
              </p>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
