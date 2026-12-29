(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// UI-only guidance: the underlying verifier still refuses. No state mutation.
const guidance=new Map([
 ['Explicit chart/source units and periods must match exactly.','Check the chart and source definitions. If they differ, choose a separately verified matching source; confirm fresh units and periods.'],
 ['Explicitly select the exact current visible worksheet named in the recipe.','Choose the recipe’s exact visible sheet. If this workbook genuinely changed, review its new mapping and create a fresh recipe.'],
 ['The recipe series name does not exactly match a current verified series.','Confirm the intended series in this presentation. If its identity changed, choose a new explicit mapping and create a fresh recipe.'],
 ['Current series names are ambiguous.','Use a separate presentation with independently verified, unambiguous series names. Do not select a series by guesswork.'],
 ['A source category nearly matches a chart category but not exactly.','Check the authoritative category definitions. If the labels genuinely differ, hold this refresh; do not rename labels just to force a match.'],
 ['CSV must contain exactly the full existing chart category set; missing and extra categories are not supported.','Check for missing or new categories. Use the verified complete matching source, or review a separate category-change workflow.'],
 ['Chart and source unit and period declarations must match exactly; no conversion is inferred.','Check units and periods against the original chart and source. Choose a verified matching source and confirm declarations again.']
]);
function recoveryGuidance(message){
  return typeof message==='string'&&guidance.has(message)?guidance.get(message):null;
}
// Legacy exact string is preserved. Non-string inputs are untouched; callers
// should render only validated strings via textContent and existing UI guards.
function appendRecovery(message){
  const instruction=recoveryGuidance(message);
  return instruction===null?message:message+' '+instruction;
}
const api=Object.freeze({recoveryGuidance,appendRecovery});if(common)module.exports=api;else root.ChartformSourceRecipeRecovery=api;

})(globalThis);
