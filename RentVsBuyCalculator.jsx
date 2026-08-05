import React, { useState, useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

const eur = (v) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(Math.round(v));

const CITY_PRESETS = [
  { name: "Madrid", price: 380000, rent: 1450 },
  { name: "Barcelona", price: 360000, rent: 1400 },
  { name: "Valencia", price: 210000, rent: 950 },
  { name: "Sevilla", price: 175000, rent: 850 },
  { name: "Bilbao", price: 290000, rent: 1100 },
];

function computeSeries(inputs) {
  const {
    price,
    downPayment,
    rentMonthly,
    mortgageRatePct,
    mortgageYears,
    appreciationPct,
    investmentReturnPct,
    purchaseCostsPct,
    ownershipCostPct,
    rentGrowthPct,
  } = inputs;

  const safePrice = Math.max(price, 1);
  const loan = Math.max(safePrice - downPayment, 0);
  const monthlyRate = mortgageRatePct / 100 / 12;
  const totalMonths = Math.max(mortgageYears, 1) * 12;

  const monthlyPayment =
    monthlyRate === 0
      ? loan / totalMonths
      : (loan * (monthlyRate * Math.pow(1 + monthlyRate, totalMonths))) /
        (Math.pow(1 + monthlyRate, totalMonths) - 1);

  const purchaseCosts = safePrice * (purchaseCostsPct / 100);

  const monthlyAppreciation = Math.pow(1 + appreciationPct / 100, 1 / 12) - 1;
  const monthlyInvReturn = Math.pow(1 + investmentReturnPct / 100, 1 / 12) - 1;
  const monthlyRentGrowth = Math.pow(1 + rentGrowthPct / 100, 1 / 12) - 1;

  const horizonYears = Math.min(Math.max(mortgageYears, 30) + 10, 45);

  let homeValue = safePrice;
  let remainingBalance = loan;
  let rent = rentMonthly;
  let investment = downPayment + purchaseCosts;

  const points = [{ year: 0, buy: safePrice - loan, rent: investment }];

  for (let month = 1; month <= horizonYears * 12; month++) {
    homeValue *= 1 + monthlyAppreciation;

    let buyOutlay;
    if (remainingBalance > 0) {
      const interestPortion = remainingBalance * monthlyRate;
      const principalPortion = monthlyPayment - interestPortion;
      remainingBalance = Math.max(remainingBalance - principalPortion, 0);
      buyOutlay = monthlyPayment;
    } else {
      buyOutlay = 0;
    }
    const ownershipCostThisMonth = homeValue * (ownershipCostPct / 100 / 12);
    buyOutlay += ownershipCostThisMonth;

    rent *= 1 + monthlyRentGrowth;

    const cashFlowDiff = buyOutlay - rent;
    investment = investment * (1 + monthlyInvReturn) + cashFlowDiff;

    if (month % 12 === 0) {
      points.push({
        year: month / 12,
        buy: Math.max(homeValue - remainingBalance, 0),
        rent: investment,
      });
    }
  }

  let breakevenYear = null;
  for (let i = 1; i < points.length; i++) {
    const prevDiff = points[i - 1].buy - points[i - 1].rent;
    const currDiff = points[i].buy - points[i].rent;
    if (prevDiff < 0 && currDiff >= 0) {
      const fraction = prevDiff / (prevDiff - currDiff);
      breakevenYear = points[i - 1].year + fraction;
      break;
    }
  }

  return { points, breakevenYear, monthlyPayment, horizonYears, purchaseCosts };
}

function CustomTooltip({ active, payload, label, currentAge }) {
  if (!active || !payload || !payload.length) return null;
  const showAge = currentAge != null && currentAge > 0;
  return (
    <div className="rvb-tooltip">
      <p className="rvb-tooltip-year">
        Año {label}{showAge ? ` · tendrías ${Math.round(currentAge + label)} años` : ""}
      </p>
      {payload.map((p) => (
        <p key={p.dataKey} className="rvb-tooltip-row">
          <span className="rvb-tooltip-dot" style={{ background: p.color }} />
          {p.name}: <strong>{eur(p.value)}</strong>
        </p>
      ))}
    </div>
  );
}

export default function RentVsBuyCalculator() {
  const [inputs, setInputs] = useState({
    price: 250000,
    downPayment: 50000,
    rentMonthly: 950,
    mortgageRatePct: 3.2,
    mortgageYears: 30,
    appreciationPct: 3,
    investmentReturnPct: 5,
    purchaseCostsPct: 11,
    ownershipCostPct: 1.5,
    rentGrowthPct: 2.5,
  });
  const [yearsStaying, setYearsStaying] = useState(10);
  const [currentAge, setCurrentAge] = useState(32);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copied, setCopied] = useState(false);

  const set = (key) => (e) => {
    const val = parseFloat(e.target.value);
    setInputs((prev) => ({ ...prev, [key]: isNaN(val) ? 0 : val }));
  };

  const applyPreset = (preset) => {
    setInputs((prev) => ({
      ...prev,
      price: preset.price,
      rentMonthly: preset.rent,
      downPayment: Math.round(preset.price * 0.2),
    }));
  };

  const { points, breakevenYear, monthlyPayment, horizonYears } = useMemo(
    () => computeSeries(inputs),
    [inputs]
  );

  const entradaPct =
    inputs.price > 0 ? ((inputs.downPayment / inputs.price) * 100).toFixed(0) : 0;

  const clampedYears = Math.min(Math.round(yearsStaying), horizonYears);
  const pointAtStay = points[clampedYears] || points[points.length - 1];
  const diffAtStay = pointAtStay.buy - pointAtStay.rent;
  const buyWinsAtStay = diffAtStay >= 0;

  const hasAge = currentAge > 0;
  const ageAtStay = hasAge ? Math.round(currentAge + clampedYears) : null;
  const ageAtBreakeven =
    hasAge && breakevenYear != null ? Math.round(currentAge + Math.ceil(breakevenYear)) : null;

  const handleCopy = () => {
    const summary =
      `Alquilar vs comprar — mi caso\n` +
      `Vivienda: ${eur(inputs.price)} | Entrada: ${eur(inputs.downPayment)} (${entradaPct}%) | Alquiler: ${eur(inputs.rentMonthly)}/mes\n` +
      `Si me quedo ${clampedYears} años${ageAtStay ? ` (hasta los ${ageAtStay})` : ""}: me compensa ${buyWinsAtStay ? "COMPRAR" : "ALQUILAR"} (diferencia aprox. ${eur(Math.abs(diffAtStay))})\n` +
      (breakevenYear != null
        ? `Punto de equilibrio general: año ${Math.ceil(breakevenYear)}${ageAtBreakeven ? ` (con ${ageAtBreakeven} años)` : ""}\n`
        : `Con estos números, alquilar sale mejor en todo el periodo analizado.\n`) +
      `Cuota de hipoteca estimada: ${eur(monthlyPayment)}/mes`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="rvb-root">
      <style>{`
        .rvb-root {
          --paper: #F1EFE9;
          --paper-card: #FBFAF7;
          --ink: #16233A;
          --ink-soft: #5B6472;
          --brass: #A97D3E;
          --brass-soft: #EFE3CE;
          --teal: #2B6E68;
          --teal-soft: #DCEAE7;
          --line: #DAD5C8;
          --font-display: 'Fraunces', Georgia, serif;
          --font-body: 'Inter', -apple-system, sans-serif;
          --font-mono: 'JetBrains Mono', 'Courier New', monospace;
          --font-hand: 'Caveat', cursive;

          font-family: var(--font-body);
          background-color: var(--paper);
          background-image: radial-gradient(circle at 1px 1px, rgba(22,35,58,0.05) 1px, transparent 0);
          background-size: 15px 15px;
          color: var(--ink);
          min-height: 100%;
          padding: 32px 20px 56px;
          box-sizing: border-box;
          position: relative;
        }
        .rvb-root *, .rvb-root *::before, .rvb-root *::after { box-sizing: border-box; }
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Caveat:wght@500;600;700&display=swap');

        .rvb-header { max-width: 980px; margin: 0 auto 30px; position: relative; }
        .rvb-eyebrow {
          font-family: var(--font-mono); font-size: 12px; letter-spacing: 0.12em;
          color: var(--brass); text-transform: uppercase; margin: 0 0 10px;
        }
        .rvb-h1 {
          font-family: var(--font-display); font-weight: 600; font-size: clamp(28px, 4vw, 42px);
          line-height: 1.06; margin: 0 0 12px; color: var(--ink);
        }
        .rvb-sub { font-size: 15px; line-height: 1.55; color: var(--ink-soft); max-width: 580px; margin: 0; }

        .rvb-grid {
          max-width: 980px; margin: 0 auto; display: grid;
          grid-template-columns: 320px 1fr; gap: 26px; align-items: start;
        }
        @media (max-width: 760px) { .rvb-grid { grid-template-columns: 1fr; } }

        .rvb-panel {
          background: var(--paper-card); border: 1px solid var(--line); border-radius: 12px;
          padding: 22px; box-shadow: 0 1px 0 rgba(22,35,58,0.03), 0 10px 26px -16px rgba(22,35,58,0.35);
        }
        .rvb-panel.inputs { transform: rotate(-0.35deg); }
        .rvb-panel.results { transform: rotate(0.2deg); }
        @media (max-width: 760px) { .rvb-panel.inputs, .rvb-panel.results { transform: none; } }

        .rvb-panel h2 {
          font-family: var(--font-display); font-size: 15px; font-weight: 600; text-transform: uppercase;
          letter-spacing: 0.05em; color: var(--ink); margin: 20px 0 14px; padding-top: 14px;
          border-top: 1px solid var(--line);
        }
        .rvb-panel h2:first-child { margin-top: 0; padding-top: 0; border-top: none; }

        .rvb-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
        .rvb-preset-btn {
          font-family: var(--font-body); font-size: 12px; padding: 5px 10px; border-radius: 999px;
          border: 1px solid var(--line); background: #fff; color: var(--ink-soft); cursor: pointer;
        }
        .rvb-preset-btn:hover { border-color: var(--brass); color: var(--brass); }
        .rvb-preset-hint { font-size: 11px; color: var(--ink-soft); margin: -12px 0 16px; }

        .rvb-field { margin-bottom: 16px; }
        .rvb-field label {
          display: flex; justify-content: space-between; align-items: baseline;
          font-size: 13px; color: var(--ink-soft); margin-bottom: 6px;
        }
        .rvb-value-chip { font-family: var(--font-mono); font-size: 13px; font-weight: 600; color: var(--ink); }

        .rvb-currency-input {
          display: flex; align-items: center; border: 1px solid var(--line); border-radius: 8px;
          background: #fff; overflow: hidden;
        }
        .rvb-currency-input input {
          flex: 1; border: none; outline: none; padding: 9px 10px; font-family: var(--font-mono);
          font-size: 14px; color: var(--ink); background: transparent; min-width: 0;
        }
        .rvb-currency-input span {
          padding: 0 10px; font-family: var(--font-mono); font-size: 13px; color: var(--ink-soft);
          border-left: 1px solid var(--line); align-self: stretch; display: flex; align-items: center;
        }

        .rvb-hint { font-size: 12px; color: var(--ink-soft); margin: 6px 2px 0; }

        .rvb-root input[type="range"] {
          -webkit-appearance: none; appearance: none; width: 100%; height: 4px;
          background: var(--line); border-radius: 2px; outline: none;
        }
        .rvb-root input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%;
          background: var(--brass); border: 2px solid var(--paper-card);
          box-shadow: 0 0 0 1px var(--brass); cursor: pointer;
        }
        .rvb-root input[type="range"]::-moz-range-thumb {
          width: 16px; height: 16px; border-radius: 50%; background: var(--brass);
          border: 2px solid var(--paper-card); box-shadow: 0 0 0 1px var(--brass); cursor: pointer;
        }

        .rvb-stay-field {
          background: var(--teal-soft); border: 1px solid var(--teal); border-radius: 10px;
          padding: 14px 14px 12px; margin-bottom: 4px;
        }
        .rvb-stay-field label { color: var(--ink); font-weight: 500; }
        .rvb-stay-field input[type="range"]::-webkit-slider-thumb { background: var(--teal); box-shadow: 0 0 0 1px var(--teal); }
        .rvb-stay-field input[type="range"]::-moz-range-thumb { background: var(--teal); box-shadow: 0 0 0 1px var(--teal); }

        .rvb-advanced-toggle {
          width: 100%; margin-top: 16px; padding: 10px 12px; background: transparent;
          border: 1px dashed var(--line); border-radius: 8px; font-family: var(--font-body);
          font-size: 13px; font-weight: 500; color: var(--ink-soft); cursor: pointer; text-align: center;
        }
        .rvb-advanced-toggle:hover { border-color: var(--brass); color: var(--brass); }
        .rvb-advanced-block { margin-top: 16px; }

        .rvb-verdict {
          position: relative; background: var(--ink); color: #fff; border-radius: 10px;
          padding: 18px 20px; margin-bottom: 20px;
        }
        .rvb-verdict-label { font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.08em;
          text-transform: uppercase; color: #A9B4C4; margin: 0 0 6px; }
        .rvb-verdict-main { font-family: var(--font-display); font-size: 20px; font-weight: 600; margin: 0 0 4px; line-height: 1.3; }
        .rvb-verdict-main .highlight-buy { color: #E0B87A; }
        .rvb-verdict-main .highlight-rent { color: #7FD1C6; }
        .rvb-verdict-sub { font-size: 13px; color: #C7CEDA; margin: 0; }

        .rvb-hand-note {
          font-family: var(--font-hand); font-size: 20px; color: var(--teal); position: absolute;
          top: -28px; right: 8px; transform: rotate(-6deg); white-space: nowrap; pointer-events: none;
        }
        @media (max-width: 520px) { .rvb-hand-note { position: static; display: block; margin-bottom: 6px; transform: rotate(-2deg); } }

        .rvb-results h2 { font-family: var(--font-display); font-size: 17px; font-weight: 600; margin: 0 0 4px; }
        .rvb-results-sub { font-size: 13px; color: var(--ink-soft); margin: 0 0 14px; }

        .rvb-chart-wrap { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 12px 6px 4px; }

        .rvb-tooltip { background: var(--ink); color: #fff; padding: 10px 12px; border-radius: 8px; font-size: 12px; line-height: 1.5; }
        .rvb-tooltip-year { font-family: var(--font-mono); font-weight: 600; margin: 0 0 4px; color: var(--brass-soft); }
        .rvb-tooltip-row { margin: 0; display: flex; align-items: center; gap: 6px; }
        .rvb-tooltip-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }

        .rvb-breakeven-row { display: flex; align-items: center; gap: 20px; margin-top: 22px; padding-top: 20px; border-top: 1px solid var(--line); }
        @media (max-width: 520px) { .rvb-breakeven-row { flex-direction: column; text-align: center; } }

        .rvb-stamp {
          flex: 0 0 auto; width: 104px; height: 104px; border-radius: 50%; border: 2px dashed var(--teal);
          display: flex; flex-direction: column; align-items: center; justify-content: center;
          transform: rotate(-8deg); color: var(--teal); font-family: var(--font-mono); text-transform: uppercase; line-height: 1.3;
        }
        .rvb-stamp-top, .rvb-stamp-bottom { font-size: 9px; letter-spacing: 0.07em; }
        .rvb-stamp-main { font-size: 15px; font-weight: 700; margin: 2px 0; }

        .rvb-breakeven-copy { font-size: 14px; line-height: 1.55; color: var(--ink); margin: 0; }
        .rvb-breakeven-copy strong { color: var(--teal); }

        .rvb-actions { display: flex; align-items: center; gap: 10px; margin-top: 18px; }
        .rvb-copy-btn {
          font-family: var(--font-body); font-size: 13px; font-weight: 500; padding: 9px 14px;
          border-radius: 8px; border: 1px solid var(--ink); background: var(--paper-card); color: var(--ink); cursor: pointer;
        }
        .rvb-copy-btn:hover { background: var(--ink); color: #fff; }
        .rvb-copied-msg { font-size: 12px; color: var(--teal); font-weight: 500; }

        .rvb-disclaimer { font-size: 11px; color: var(--ink-soft); margin: 18px 0 0; line-height: 1.5; }
        .rvb-payment-note { font-size: 12px; color: var(--ink-soft); margin: 2px 0 0; }
      `}</style>

      <div className="rvb-header">
        <p className="rvb-eyebrow">Una duda con nombre y apellidos</p>
        <h1 className="rvb-h1">¿Alquilar o comprar?</h1>
        <p className="rvb-sub">
          La pregunta que no te deja dormir cuando ves subir los precios. Mete
          tus números reales y te digo, sin rodeos, en qué año empieza a
          compensarte comprar.
        </p>
      </div>

      <div className="rvb-grid">
        <section className="rvb-panel inputs">
          <h2>Tu situación</h2>

          <div className="rvb-presets">
            {CITY_PRESETS.map((c) => (
              <button key={c.name} className="rvb-preset-btn" onClick={() => applyPreset(c)}>
                {c.name}
              </button>
            ))}
          </div>
          <p className="rvb-preset-hint">Puntos de partida orientativos — ajústalos a tu caso.</p>

          <div className="rvb-field">
            <label>Precio de la vivienda</label>
            <div className="rvb-currency-input">
              <input type="number" step="5000" min="0" value={inputs.price} onChange={set("price")} />
              <span>€</span>
            </div>
          </div>

          <div className="rvb-field">
            <label>Ahorros para la entrada</label>
            <div className="rvb-currency-input">
              <input type="number" step="1000" min="0" value={inputs.downPayment} onChange={set("downPayment")} />
              <span>€</span>
            </div>
            <p className="rvb-hint">{entradaPct}% del precio de la vivienda</p>
          </div>

          <div className="rvb-field">
            <label>Alquiler mensual equivalente</label>
            <div className="rvb-currency-input">
              <input type="number" step="25" min="0" value={inputs.rentMonthly} onChange={set("rentMonthly")} />
              <span>€/mes</span>
            </div>
          </div>

          <h2>Hipoteca</h2>

          <div className="rvb-field">
            <label>Interés <span className="rvb-value-chip">{inputs.mortgageRatePct.toFixed(1)}%</span></label>
            <input type="range" min="0.5" max="6" step="0.1" value={inputs.mortgageRatePct} onChange={set("mortgageRatePct")} />
          </div>

          <div className="rvb-field">
            <label>Duración <span className="rvb-value-chip">{inputs.mortgageYears} años</span></label>
            <input type="range" min="15" max="40" step="1" value={inputs.mortgageYears} onChange={set("mortgageYears")} />
            <p className="rvb-payment-note">Cuota estimada: {eur(monthlyPayment)}/mes</p>
          </div>

          <h2>Tu horizonte</h2>
          <div className="rvb-field">
            <label>Tu edad actual (opcional)</label>
            <div className="rvb-currency-input">
              <input
                type="number"
                min="0"
                max="99"
                step="1"
                value={currentAge}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setCurrentAge(isNaN(val) ? 0 : val);
                }}
              />
              <span>años</span>
            </div>
            <p className="rvb-hint">Ponla a 0 si prefieres no verla — solo se usa para traducir los años a edades.</p>
          </div>
          <div className="rvb-field rvb-stay-field">
            <label>¿Cuántos años planeas quedarte? <span className="rvb-value-chip">{yearsStaying} años</span></label>
            <input type="range" min="1" max="30" step="1" value={yearsStaying} onChange={(e) => setYearsStaying(parseFloat(e.target.value))} />
            {hasAge && <p className="rvb-hint">Hasta que tengas {ageAtStay} años</p>}
          </div>

          <button className="rvb-advanced-toggle" onClick={() => setShowAdvanced((v) => !v)}>
            {showAdvanced ? "Ocultar ajustes avanzados" : "Afinar los números (avanzado)"}
          </button>

          {showAdvanced && (
            <div className="rvb-advanced-block">
              <div className="rvb-field">
                <label>Revalorización anual vivienda <span className="rvb-value-chip">{inputs.appreciationPct.toFixed(1)}%</span></label>
                <input type="range" min="-2" max="8" step="0.5" value={inputs.appreciationPct} onChange={set("appreciationPct")} />
              </div>
              <div className="rvb-field">
                <label>Rentabilidad inversión alternativa <span className="rvb-value-chip">{inputs.investmentReturnPct.toFixed(1)}%</span></label>
                <input type="range" min="0" max="10" step="0.5" value={inputs.investmentReturnPct} onChange={set("investmentReturnPct")} />
              </div>
              <div className="rvb-field">
                <label>Gastos de compra (notaría, impuestos...) <span className="rvb-value-chip">{inputs.purchaseCostsPct.toFixed(0)}%</span></label>
                <input type="range" min="6" max="14" step="0.5" value={inputs.purchaseCostsPct} onChange={set("purchaseCostsPct")} />
              </div>
              <div className="rvb-field">
                <label>Gastos anuales como propietario <span className="rvb-value-chip">{inputs.ownershipCostPct.toFixed(1)}%</span></label>
                <input type="range" min="0.5" max="3" step="0.1" value={inputs.ownershipCostPct} onChange={set("ownershipCostPct")} />
              </div>
              <div className="rvb-field">
                <label>Crecimiento anual del alquiler <span className="rvb-value-chip">{inputs.rentGrowthPct.toFixed(1)}%</span></label>
                <input type="range" min="0" max="6" step="0.5" value={inputs.rentGrowthPct} onChange={set("rentGrowthPct")} />
              </div>
            </div>
          )}
        </section>

        <section className="rvb-panel results">
          <div className="rvb-verdict">
            <span className="rvb-hand-note">tu respuesta ↴</span>
            <p className="rvb-verdict-label">
              Si te quedas {clampedYears} años{hasAge ? ` (hasta los ${ageAtStay})` : ""}
            </p>
            <p className="rvb-verdict-main">
              Te compensa{" "}
              <span className={buyWinsAtStay ? "highlight-buy" : "highlight-rent"}>
                {buyWinsAtStay ? "COMPRAR" : "ALQUILAR"}
              </span>
            </p>
            <p className="rvb-verdict-sub">
              Diferencia de patrimonio estimada: {eur(Math.abs(diffAtStay))}
            </p>
          </div>

          <h2>Patrimonio neto acumulado</h2>
          <p className="rvb-results-sub">
            Comprar (equity de la vivienda) frente a alquilar e invertir la diferencia, a {horizonYears} años vista.
          </p>

          <div className="rvb-chart-wrap">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={points} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#DAD5C8" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" tickFormatter={(y) => `${y}a`} stroke="#5B6472"
                  tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "#DAD5C8" }} />
                <YAxis tickFormatter={(v) => `${Math.round(v / 1000)}k€`} stroke="#5B6472"
                  tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }} tickLine={false} axisLine={false} width={54} />
                <Tooltip content={(props) => <CustomTooltip {...props} currentAge={hasAge ? currentAge : null} />} />
                <Legend wrapperStyle={{ fontFamily: "Inter, sans-serif", fontSize: 13, paddingTop: 10 }} />
                <Line type="monotone" dataKey="buy" name="Comprar" stroke="#A97D3E" strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="rent" name="Alquilar + invertir" stroke="#2B6E68" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="rvb-breakeven-row">
            <div className="rvb-stamp">
              <span className="rvb-stamp-top">Punto de</span>
              <span className="rvb-stamp-main">{breakevenYear != null ? `Año ${Math.ceil(breakevenYear)}` : "Sin cruce"}</span>
              <span className="rvb-stamp-bottom">equilibrio</span>
            </div>
            <p className="rvb-breakeven-copy">
              {breakevenYear != null ? (
                <>
                  Con estos números, comprar empieza a compensarte a partir del{" "}
                  <strong>año {Math.ceil(breakevenYear)}</strong>
                  {ageAtBreakeven ? <> (cuando tengas <strong>{ageAtBreakeven} años</strong>)</> : null}. Antes
                  de eso, más te vale seguir alquilando e invirtiendo la diferencia.
                </>
              ) : (
                <>Con estos números, alquilar e invertir la diferencia sale mejor durante todo el periodo mostrado ({horizonYears} años).</>
              )}
            </p>
          </div>

          <div className="rvb-actions">
            <button className="rvb-copy-btn" onClick={handleCopy}>Copiar resumen para compartir</button>
            {copied && <span className="rvb-copied-msg">¡Copiado! Pégaselo a quien tome la decisión contigo.</span>}
          </div>

          <p className="rvb-disclaimer">
            Modelo simplificado con fines informativos. No constituye asesoramiento financiero ni fiscal.
            No contempla cambios de residencia, deducciones fiscales ni escenarios de refinanciación.
          </p>
        </section>
      </div><section
  style={{
    maxWidth: "980px",
    margin: "60px auto 0",
    background: "#FBFAF7",
    padding: "40px",
    borderRadius: "12px",
    border: "1px solid #DAD5C8",
    lineHeight: "1.8",
  }}
>
  <h2>¿Es mejor alquilar o comprar una vivienda?</h2>

  <p>
    La respuesta depende de muchos factores: el precio de la vivienda, el
    alquiler mensual, el tipo de interés de la hipoteca, el dinero que tengas
    ahorrado para la entrada y el tiempo que pienses vivir en esa casa.
  </p>

  <p>
    Esta calculadora compara ambos escenarios y estima cómo evolucionaría tu
    patrimonio con el paso de los años para ayudarte a tomar una decisión basada
    en números y no solo en intuiciones.
  </p>

  <h2>¿Cómo funciona esta calculadora?</h2>

  <p>
    El cálculo tiene en cuenta la cuota hipotecaria, la revalorización esperada
    de la vivienda, los gastos de compra, los costes de ser propietario, la
    evolución del alquiler y la rentabilidad que podrías obtener invirtiendo el
    dinero que no destinas a comprar una vivienda.
  </p>

  <h2>¿Cuándo suele compensar comprar?</h2>

  <p>
    En general, comprar suele ser más interesante cuando vas a permanecer muchos
    años en la misma vivienda, dispones de una entrada suficiente y el coste de
    la hipoteca no supera ampliamente el coste del alquiler equivalente.
  </p>

  <p>
    Si tu situación puede cambiar en pocos años o prefieres mantener una mayor
    flexibilidad financiera, alquilar puede ser una alternativa más eficiente.
  </p>
</section>
    </div>
  );
}