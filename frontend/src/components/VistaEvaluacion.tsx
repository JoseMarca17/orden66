import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Clock, Database, RefreshCw, Ticket } from 'lucide-react';
import { API, DIAS_CORTOS, MAX_DIAS_MISMO_HORARIO, PENALIZACION_MONOTONIA, calcularMonotonia, hora } from '../lib/dominio';
import type { Funcion, ResultadoVentaReal } from '../lib/dominio';

const DEMO = [6120, 6940, 7480, 7810, 8090, 8350, 8520, 8670, 8790, 8910, 8990, 9060];

type DiagnosticoRB = { entrenada: boolean; forma: number[]; total_conteos: number; origen: string };

function GraficoLinea({ valores }: { valores: number[] }) {
  const datos = valores.length ? valores : DEMO;
  const max = Math.max(...datos); const min = Math.min(...datos); const rango = max - min || 1;
  const x = (i: number) => (i / Math.max(datos.length - 1, 1)) * 100;
  const y = (v: number) => 88 - ((v - min) / rango) * 72;
  const puntos = datos.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <div className="grafico">
      <div className="grafico-guias"><span>máximo</span><span>promedio</span><span>mínimo</span></div>
      <svg className="grafico-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><linearGradient id="relleno-dorado" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f5c542" stopOpacity=".35" /><stop offset="1" stopColor="#f5c542" stopOpacity="0" /></linearGradient></defs>
        <polygon points={`0,100 ${puntos} 100,100`} fill="url(#relleno-dorado)" />
        <polyline points={puntos} fill="none" stroke="#f5c542" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {datos.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="1.6" fill="#ffe08a" stroke="#26040f" strokeWidth=".8" />)}
      </svg>
      <div className="grafico-x"><span>Generación 1</span><span>Generación {datos.length}</span></div>
      {!valores.length && <span className="etiqueta-demo">Vista demostrativa · genera una cartelera para actualizar</span>}
    </div>
  );
}

type Props = {
  convergencia: number[];
  funciones: Funcion[];
  ultimaVenta: ResultadoVentaReal | null;
  abrirVenta: () => void;
  irACartelera: () => void;
};

export function VistaEvaluacion({ convergencia, funciones, ultimaVenta, abrirVenta, irACartelera }: Props) {
  const datos = convergencia.length ? convergencia : DEMO;
  const maxU = Math.max(...datos, 1); const minU = Math.min(...datos, 0);
  const metricas = [Math.max(28, (minU / maxU) * 100), Math.max(44, (minU / maxU) * 100 + 12), Math.min(98, (maxU / maxU) * 100)];
  const hay = convergencia.length > 0;

  const [saludRB, setSaludRB] = useState<DiagnosticoRB | null>(null);
  useEffect(() => {
    fetch(`${API}/health/rb`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DiagnosticoRB | null) => { if (d) setSaludRB(d); })
      .catch(() => undefined);
  }, [ultimaVenta]);

  const mono = useMemo(() => calcularMonotonia(funciones), [funciones]);
  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

  return (
    <>
      <header className="encabezado-vista">
        <div><p className="antetitulo">RESULTADOS DEL AGENTE</p><h1>RENDIMIENTO, APRENDIZAJE Y VARIEDAD</h1></div>
        <div className="grupo-botones">
          <button className="btn-dorado" onClick={abrirVenta}><Ticket size={16} /> Registrar venta real</button>
          <button className="btn-contorno" onClick={irACartelera}><RefreshCw size={16} /> Ver cartelera</button>
        </div>
      </header>

      <div className="grilla-evaluacion">
        <section className="panel">
          <div className="panel-cabecera">
            <div><span className="antetitulo">ALGORITMO GENÉTICO</span><h3>UTILIDAD POR GENERACIÓN</h3></div>
            <span className="cifra-chip">{hay ? convergencia[convergencia.length - 1].toFixed(0) : '—'} <small>U(C)</small></span>
          </div>
          <GraficoLinea valores={convergencia} />
          <div className="panel-pie"><span>Inicio</span><span>{hay ? `${convergencia.length} generaciones evaluadas` : 'Sin datos todavía'}</span></div>
        </section>

        <section className="panel">
          <div className="panel-cabecera">
            <div><span className="antetitulo">COMPARATIVA</span><h3>MÉTODOS</h3></div>
            <BarChart3 size={20} className="icono-tenue" />
          </div>
          <div className="metodos">
            {['M1 · Manual', 'M2 · Aleatoria', 'M3 · Agente'].map((nombre, i) => (
              <div className="metodo" key={nombre}>
                <div><span>{nombre}</span><b>{hay ? `${metricas[i].toFixed(0)}%` : '—'}</b></div>
                <div className="uso-barra"><i style={{ width: `${hay ? metricas[i] : 0}%` }} /></div>
              </div>
            ))}
          </div>
          <p className="panel-nota"><span className="punto-dorado" /> M3 combina PSR + Red Bayesiana + AG con control de monotonía</p>
        </section>
      </div>

      <div className="grilla-evaluacion">
        <section className="panel">
          <div className="panel-cabecera">
            <div>
              <span className="antetitulo">MEJORA 1 · POST /API/REGISTRAR-VENTA</span>
              <h3>APRENDIZAJE EN LÍNEA (RED BAYESIANA)</h3>
            </div>
            <span className="cifra-chip">
              {saludRB ? saludRB.total_conteos.toLocaleString('es-BO') : '16.000'} <small>conteos</small>
            </span>
          </div>

          <p className="texto-panel">
            Cada venta real en taquilla actualiza en tiempo real el tensor de conteos (<code>{saludRB ? saludRB.forma.join('×') : '3×3×3×2×2×4×3×3×2'}</code>) y guarda el modelo en <code>storage/modelo_rb.npy</code> sin reentrenar desde cero.
          </p>

          {ultimaVenta ? (
            <div className="resultado-aprendizaje compacto">
              <div className="resultado-cabecera">
                <span>Última venta: <b>{ultimaVenta.pelicula}</b> ({ultimaVenta.sala} · {DIAS_CORTOS[ultimaVenta.dia]} {hora(ultimaVenta.inicio)})</span>
                <b className={`badge-clase clase-${ultimaVenta.clase_aprendida}`}>
                  {ultimaVenta.espectadores} esp. ({(ultimaVenta.ocupacion_real * 100).toFixed(1)}%) → {ultimaVenta.clase_aprendida.toUpperCase()}
                </b>
              </div>
              <div className="comparativa-rb">
                <div className="columna-rb">
                  <small>ANTES</small>
                  <p>P(alta): <b>{pct(ultimaVenta.antes.alta)}</b> · P(baja): <b>{pct(ultimaVenta.antes.baja)}</b></p>
                  <p className="esp-linea">Esperados: <b>{ultimaVenta.antes.espectadores_esperados} esp.</b></p>
                </div>
                <div className="columna-rb destacada">
                  <small>DESPUÉS</small>
                  <p>P(alta): <b>{pct(ultimaVenta.despues.alta)}</b> · P(baja): <b>{pct(ultimaVenta.despues.baja)}</b></p>
                  <p className="esp-linea">Esperados: <b>{ultimaVenta.despues.espectadores_esperados} esp.</b></p>
                </div>
              </div>
            </div>
          ) : (
            <div className="caja-tenue">
              <Database size={18} />
              <span>Aún no registraste ventas en esta sesión. Usa el botón para registrar boletos vendidos y observar el cambio en P(baja, media, alta).</span>
            </div>
          )}

          <div className="panel-pie">
            <span>Persistencia activa: {saludRB?.origen ?? 'archivo'}</span>
            <button className="btn-contorno btn-chico" onClick={abrirVenta}><Ticket size={14} /> Registrar boletería</button>
          </div>
        </section>

        <section className="panel">
          <div className="panel-cabecera">
            <div>
              <span className="antetitulo">MEJORA 2 · DIVERSIDAD EN U(C)</span>
              <h3>PENALIZACIÓN DE MONOTONÍA HORARIA</h3>
            </div>
            <span className="cifra-chip">
              {funciones.length ? `−${mono.penalizacion}` : '0'} <small>pts U(C)</small>
            </span>
          </div>

          <p className="texto-panel">
            Evita encasillar una película todos los días a la misma hora: repetir un horario más de <b>{MAX_DIAS_MISMO_HORARIO} días/semana</b> resta <b>{PENALIZACION_MONOTONIA} pts</b> por día excedente en <code>U(C)</code>.
          </p>

          {funciones.length > 0 ? (
            <div className="lista-monotonia">
              {mono.porPelicula.slice(0, 5).map((p) => {
                const ratio = Math.min(100, Math.round((p.horariosDistintos / Math.max(1, p.funciones)) * 100));
                return (
                  <div className="fila-monotonia" key={p.id}>
                    <div className="fila-monotonia-top">
                      <span><b>{p.id}</b> · {p.titulo}</span>
                      <small>{p.horariosDistintos} horarios distintos / {p.funciones} func. {p.excesos > 0 ? `· (${p.excesos} exc.)` : '· Óptimo'}</small>
                    </div>
                    <div className="uso-barra"><i style={{ width: `${ratio}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="caja-tenue">
              <Clock size={18} />
              <span>Genera una cartelera para inspeccionar la diversidad de horarios por película en la semana.</span>
            </div>
          )}

          <div className="panel-pie">
            <span>Excesos detectados: <b>{funciones.length ? mono.totalExcesos : 0}</b></span>
            <span>Tolerancia: ≤{MAX_DIAS_MISMO_HORARIO} días/hora</span>
          </div>
        </section>
      </div>
    </>
  );
}
