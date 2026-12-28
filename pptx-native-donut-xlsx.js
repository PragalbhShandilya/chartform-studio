// Fixed standalone native doughnut adapter. Public API unchanged.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports,core=common?require('./pptx-native-circular-xlsx.js'):root.PptxNativeCircularXlsx;
 if(!core?.donut)throw Error('Local native doughnut weight engine is unavailable');
 if(common)module.exports=core.donut;else root.PptxNativeDonutXlsx=core.donut;
})(globalThis);
