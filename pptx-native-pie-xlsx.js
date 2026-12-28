// Unpublished fixed standalone native 2-D pie General-only XLSX adapter.
// No UI, generic chart-type parameter, CSV, formatted-number or batch path.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports,core=common?require('./pptx-native-circular-xlsx.js'):root.PptxNativeCircularXlsx;
 if(!core?.pie)throw Error('Local native pie weight engine is unavailable');
 if(common)module.exports=core.pie;else root.PptxNativePieXlsx=core.pie;
})(globalThis);
