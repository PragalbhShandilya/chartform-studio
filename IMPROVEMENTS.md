# Chartform improvement checklist

Implementation and verification are tracked separately. Each entry describes an observable outcome.

## Word cloud and template gallery

1. Give the word cloud a clear focal word
2. Show a tighter cloud silhouette
3. Make secondary words readable at card size
4. Use a coherent sample vocabulary
5. Distinguish word weights with tonal contrast
6. Preserve the cloud’s editable source
7. Improve gallery card keyboard focus
8. Match pointer and keyboard preview affordances
9. Increase template filter hit areas
10. Show selected filters with a distinct border
11. Improve search field focus contrast
12. Keep long search terms inside the input
13. Prevent long template titles from clipping
14. Balance multiline card descriptions
15. Align template actions consistently
16. Reduce layout jumps between cards
17. Retain separation between thumbnails and card text
18. Adapt card gaps on small screens
19. Keep template controls usable at 200% zoom
20. Improve gallery empty-state spacing
21. Respect reduced motion on thumbnail hover
22. Avoid sticky hover effects on touch
23. Improve template previews in forced colors
24. Prevent horizontal gallery overflow
25. Test filtered word-cloud discovery

## Motion and presentation

26. Make the current animation step visually prominent
27. Distinguish elapsed and upcoming steps
28. Improve cue text wrapping
29. Use tabular numbers for step counters
30. Keep playback controls aligned
31. Enlarge transport hit areas
32. Give playback controls visible keyboard focus
33. Clarify disabled transport controls
34. Wrap transport controls on narrow screens
35. Improve scrubber focus visibility
36. Increase scrubber touch target
37. Improve timeline marker contrast
38. Distinguish the current keyframe
39. Improve timing-field alignment
40. Make timing values easier to scan
41. Prevent easing selectors from overflowing
42. Improve motion status spacing
43. Make presenter controls legible over light content
44. Keep presenter controls legible over dark content
45. Support safe-area padding in presentation
46. Constrain long presenter cues
47. Avoid motion UI transitions under reduced motion
48. Support high-contrast playback controls
49. Keep motion editors usable at 200% zoom
50. Verify click-through and keyboard stepping

## Data and comparison

51. Keep numeric summary figures aligned
52. Make summary headers easier to distinguish
53. Right-size comparison selectors
54. Wrap long comparison captions
55. Use tabular numbers for changes
56. Treat long source names safely
57. Improve data issue list spacing
58. Emphasize row counts
59. Improve sheet pager hit areas
60. Keep page numbers readable
61. Clarify keyboard focus in pager
62. Let paging controls wrap on narrow screens
63. Align jump-to-row input and button
64. Improve selected cell visibility in high contrast
65. Improve editor focus visibility
66. Keep full-view editor actions reachable on narrow screens
67. Make table headers readable when wrapping
68. Keep long analysis values inside their panel
69. Improve row editor field spacing
70. Keep row editor labels associated visually with values
71. Make data status messages easier to scan
72. Improve comparison download button alignment
73. Keep tall comparison previews inside dialog bounds
74. Make data tables legible when printing
75. Verify edits propagate to financial figures

## Export and dialog usability

76. Constrain wide dialog content to the viewport
77. Keep tall dialogs scrollable
78. Preserve dialog padding on small screens
79. Improve dialog title wrapping
80. Align dialog title and dismiss controls
81. Enlarge dialog dismiss targets
82. Add clear focus indicators to dismiss controls
83. Improve distinction between dialog and backdrop
84. Keep form controls within dialog bounds
85. Make long selected filenames wrap
86. Improve upload status spacing
87. Keep reference images proportional
88. Constrain reference images to viewport height
89. Make comparison preview scale proportionally
90. Improve saved-style form spacing
91. Keep dialog action text centered
92. Wrap dialog action rows on narrow screens
93. Make destructive actions distinct in high contrast
94. Respect safe-area insets in dialogs
95. Use reduced motion for dialog transitions
96. Prevent background scroll chaining from dialogs
97. Improve dialog keyboard focus visibility
98. Maintain contrast for disabled dialog controls
99. Improve file-input button legibility
100. Verify the release assets and cache versions

## Verification

The automated project suite covers editable word-cloud content, template filtering, formula calculations, animation sequencing and saved-project recovery. Browser checks covered both quarterly templates, forward and backward presentation steps, reduced motion, the word-cloud card at 1440, 640 and 360 CSS pixels, and a narrow dialog. The desktop card was also reviewed as a screenshot at its displayed size. These checks cover representative workflows. Physical device safe-area behavior, assistive technology and every individual control at native 200% browser zoom have not been independently verified.
