# Template flexibility

The Templates gallery ships 48 charts covering 23 chart types and 22 infographic layouts. The cards open editable projects with sample data. Chart and infographic exports render saved styling and annotations from the same project state used by Studio.

| Object | Studio editing | Rendered result |
| --- | --- | --- |
| Standalone chart | Edit the title, data and chart options. Use axes and legends when the chart type provides them. | The chart retains its sample data structure and applies the saved settings. |
| Chart mark | Set a color for the relevant data item or aggregate. Hover for its value or summary. | The color follows the mark. A histogram colors the bin containing the selected observation, and a box summary is styled by series. |
| Infographic block | Select, move or resize the block. Open **Edit chart** for a chart block to use the standalone editor. | The block keeps its saved bounds and chart settings. |
| Infographic word, timeline dot or flow link | Apply local mark styling within its block. A word can also be moved or formatted individually. | The mark reflects its own saved styling. |
| Canvas annotation | Add, move or style text, shapes and connectors. | Exports show these annotations without Studio editing handles. |

Run `node tests/template-flexibility.cjs` to render all 70 gallery presets through the Studio SVG renderer. The test checks finite SVG geometry, title and block editing hooks, tooltip targets, overlay placement, and color persistence in standalone editor and export renders. It also checks mark colors in every supported data block across the infographic gallery, and verifies that overlay anchoring can use an invisible line point on a scaled canvas.

The test runs in Node with synthetic text metrics and a coordinate-transform fixture. Browser interaction checks remain useful for pointer hit testing, focus, and font-dependent layout.
