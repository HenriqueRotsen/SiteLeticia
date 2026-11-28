"use client";

// Análise do plano — uso clínico (admin). Não renderizar na área do paciente.
// Duas partes: o resumo em faixa no topo da prescrição (`variant="summary"`) e a
// análise completa em largura total no fim da página (`variant="details"`).

import { useMemo } from "react";
import { ArrowDown } from "lucide-react";
import DietClinicalInsight from "@/components/ui/DietClinicalInsight";
import FatSecretNutrientGrid from "@/components/ui/FatSecretNutrientGrid";
import NutrientAnalysisVisual from "@/components/ui/NutrientAnalysisVisual";
import { classifyEnergyDensity, formatDensityValue, getClinicalDensityInsight } from "@/lib/foods/energy-density";
import { computeMenuAnalysis, formatGrams, formatKcalValue } from "@/lib/foods/nutrition";

export const ANALYSIS_ANCHOR_ID = "analise-do-plano";

function useDietAnalysis({ totals, items, targetKcal, patientGoal, showClinicalInsights }) {
  return useMemo(() => {
    const totalFoodGrams = items.reduce(
      (sum, item) => sum + Number(item.quantity || 0) * Number(item.portionG || 0),
      0
    );
    const analysis = computeMenuAnalysis(totals, totalFoodGrams);
    const hasTarget = targetKcal != null && targetKcal > 0;
    return {
      analysis,
      hasEstimatedWeight: items.some((item) => item.portionEstimated) && totalFoodGrams > 0,
      hasTarget,
      kcalDiff: hasTarget ? Math.round((Number(analysis.totals.kcal) || 0) - targetKcal) : null,
      clinicalInsight: showClinicalInsights
        ? getClinicalDensityInsight({ density: analysis.caloricDensity, goal: patientGoal, scope: "plano" })
        : null
    };
  }, [totals, items, targetKcal, patientGoal, showClinicalInsights]);
}

const PANEL = "rounded-2xl border border-olive-900/10 bg-porcelain/95 shadow-card";

function formatPerKg(grams, weightKg) {
  const weight = Number(weightKg);
  if (!weight || !grams) return null;
  return `${(grams / weight).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} g/kg`;
}

function SummaryTile({ label, children, className = "" }) {
  return (
    <div className={`min-w-0 rounded-2xl border border-olive-900/8 bg-white/80 px-3.5 py-3 ${className}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-graphite/45">{label}</p>
      {children}
    </div>
  );
}

function MacroTile({ macro, weightKg }) {
  const perKg = formatPerKg(macro.grams, weightKg);
  return (
    <SummaryTile label={macro.label}>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <p className="text-lg font-semibold tabular-nums text-graphite">{formatGrams(macro.grams)}</p>
        <p className="text-sm font-semibold tabular-nums" style={{ color: macro.color }}>
          {macro.percent}%
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-linen">
        <div className="h-full rounded-full" style={{ width: `${Math.min(macro.percent, 100)}%`, backgroundColor: macro.color }} />
      </div>
      <p className="mt-1.5 truncate text-[11px] tabular-nums text-graphite/55">
        {macro.kcal} kcal{perKg ? ` · ${perKg}` : ""}
      </p>
    </SummaryTile>
  );
}

function PlanSummary({ analysis, hasTarget, targetKcal, targetLabel, kcalDiff, mealCount, itemCount, weightKg }) {
  const density = analysis.caloricDensity;
  const densityClass = classifyEnergyDensity(density);
  const macros = [analysis.macros.protein, analysis.macros.carbs, analysis.macros.fat];
  const diffTone =
    kcalDiff == null ? "" : Math.abs(kcalDiff) <= Math.max(50, targetKcal * 0.05) ? "text-olive-800" : "text-amber-800";

  return (
    <section className={`${PANEL} @container p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-graphite/60">
          <span className="font-semibold text-graphite">Total do plano</span> · {mealCount} refeições · {itemCount} itens
          {analysis.totalFoodGrams > 0 ? ` · ${Math.round(analysis.totalFoodGrams).toLocaleString("pt-BR")} g` : ""}
        </p>
        <a
          href={`#${ANALYSIS_ANCHOR_ID}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-olive-800 hover:underline"
        >
          Análise completa
          <ArrowDown className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Pela largura do próprio card (sidebar aberta, notebook, celular): 2, 3 ou 5 colunas. */}
      <div className="grid grid-cols-2 gap-2.5 @[34rem]:grid-cols-3 @[54rem]:grid-cols-5">
        <SummaryTile label="Energia" className="col-span-2 border-olive-200 bg-olive-50/70 @[34rem]:col-span-1">
          <p className="mt-1 text-2xl font-semibold tabular-nums text-olive-900">{formatKcalValue(analysis.totals.kcal)}</p>
          {hasTarget ? (
            <p className="mt-1 text-xs text-graphite/60">
              {targetLabel}: {formatKcalValue(targetKcal)}
              <span className={`ml-1 font-semibold ${diffTone}`}>
                ({kcalDiff > 0 ? "+" : ""}
                {kcalDiff})
              </span>
            </p>
          ) : (
            <p className="mt-1 text-xs text-graphite/45">Sem meta calculada</p>
          )}
        </SummaryTile>

        {macros.map((macro) => (
          <MacroTile key={macro.label} macro={macro} weightKg={weightKg} />
        ))}

        <SummaryTile label="Densidade" className="@[34rem]:col-span-2 @[54rem]:col-span-1">
          {density == null ? (
            <p className="mt-1 text-sm text-graphite/50">Sem peso total</p>
          ) : (
            <>
              <p className="mt-1 text-lg font-semibold tabular-nums text-graphite">{formatDensityValue(density)}</p>
              {densityClass ? (
                <span className="mt-1 inline-flex rounded-full bg-olive-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-olive-900">
                  {densityClass.label}
                </span>
              ) : null}
            </>
          )}
        </SummaryTile>
      </div>
    </section>
  );
}

function PlanDetails({ analysis, clinicalInsight, hasEstimatedWeight }) {
  return (
    <section id={ANALYSIS_ANCHOR_ID} className={`${PANEL} @container scroll-mt-6 overflow-hidden`}>
      <div className="border-b border-olive-900/10 px-5 py-4 sm:px-6">
        <h3 className="text-lg font-semibold text-graphite">Análise do plano</h3>
        <p className="mt-0.5 text-sm text-graphite/55">Nutrientes, densidade calórica e distribuição dos macros.</p>
      </div>

      {clinicalInsight ? (
        <div className="border-b border-olive-900/10 px-5 py-4 sm:px-6">
          <DietClinicalInsight insight={clinicalInsight} />
        </div>
      ) : null}

      <div className="space-y-6 px-5 py-5 sm:px-6">
        <FatSecretNutrientGrid totals={analysis.totals} title="Nutrientes do plano" />
        <NutrientAnalysisVisual
          analysis={analysis}
          macrosTitle="Distribuição"
          densityTitle="Densidade calórica"
          distributionTitle="Calorias por macro"
          densityNote={hasEstimatedWeight ? "Algumas porções vieram sem gramas no CSV; o peso usado é estimado." : null}
          compact
        />
      </div>
    </section>
  );
}

export default function DietNutrientAnalysis({
  variant = "summary",
  totals,
  items,
  mealCount = 0,
  itemCount = 0,
  targetKcal = null,
  targetLabel = "Meta (GET)",
  patientGoal = null,
  weightKg = null,
  showClinicalInsights = true
}) {
  const { analysis, hasEstimatedWeight, hasTarget, kcalDiff, clinicalInsight } = useDietAnalysis({
    totals,
    items,
    targetKcal,
    patientGoal,
    showClinicalInsights
  });

  if (!itemCount) return null;

  if (variant === "details") {
    return <PlanDetails analysis={analysis} clinicalInsight={clinicalInsight} hasEstimatedWeight={hasEstimatedWeight} />;
  }

  return (
    <PlanSummary
      analysis={analysis}
      hasTarget={hasTarget}
      targetKcal={targetKcal}
      targetLabel={targetLabel}
      kcalDiff={kcalDiff}
      mealCount={mealCount}
      itemCount={itemCount}
      weightKg={weightKg}
    />
  );
}
