// The model output stopped at token limit. Preserve its 24 named fixtures;
// repair the 201-row expectation and use structuredClone (Infinity-safe).
'use strict';
const assert=require('node:assert/strict');
const {auditClaim}=require('../claim-audit.js');
    const tests = [
        // --- Basic Trends ---
        {
            name: "Strictly Increasing - Success",
            rows: [{ key: "a", value: 1 }, { key: "b", value: 2 }, { key: "c", value: 3 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "supported" }
        },
        {
            name: "Strictly Decreasing - Success",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 5 }, { key: "c", value: 1 }],
            claim: { kind: "strictlyDecreasing" },
            expected: { status: "supported" }
        },
        {
            name: "Flat - Success",
            rows: [{ key: "a", value: 5 }, { key: "b", value: 5 }, { key: "c", value: 5 }],
            claim: { kind: "flat" },
            expected: { status: "supported" }
        },
        {
            name: "Peak - Success",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 50 }, { key: "c", value: 20 }],
            claim: { kind: "peak", key: "b" },
            expected: { status: "supported" }
        },
        {
            name: "Peak Tie - Contradicted",
            rows: [{ key: "a", value: 50 }, { key: "b", value: 50 }, { key: "c", value: 10 }],
            claim: { kind: "peak", key: "a" },
            expected: { status: "contradicted" }
        },

        // --- Change Calculations ---
        {
            name: "Change Absolute - Success",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 15 }],
            claim: { kind: "change", from: "a", to: "b", mode: "absolute", expected: 5, unit: "number", tolerance: 0.01 },
            expected: { status: "supported" }
        },
        {
            name: "Change RelativePercent - Success",
            rows: [{ key: "a", value: 100 }, { key: "b", value: 110 }],
            claim: { kind: "change", from: "a", to: "b", mode: "relativePercent", expected: 10, unit: "percent", tolerance: 0.01 },
            expected: { status: "supported" }
        },
        {
            name: "Change PercentagePoints - Success",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 15 }],
            claim: { kind: "change", from: "a", to: "b", mode: "percentagePoints", expected: 5, unit: "percent", tolerance: 0.01 },
            expected: { status: "supported" }
        },
        {
            name: "RelativePercent Zero Baseline - Unverifiable",
            rows: [{ key: "a", value: 0 }, { key: "b", value: 10 }],
            claim: { kind: "change", from: "a", to: "b", mode: "relativePercent", expected: 100, unit: "percent", tolerance: 0.01 },
            expected: { status: "unverifiable" }
        },

        // --- Validation & Edge Cases ---
        {
            name: "Null Value - Unverifiable",
            rows: [{ key: "a", value: 10 }, { key: "b", value: null }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Non-Finite Value - Unverifiable",
            rows: [{ key: "a", value: 10 }, { key: "b", value: Infinity }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Duplicate Keys - Unverifiable",
            rows: [{ key: "a", value: 1 }, { key: "a", value: 2 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Missing Key - Unverifiable",
            rows: [{ key: "a", value: 10 }],
            claim: { kind: "change", from: "a", to: "b", mode: "absolute", expected: 5, unit: "number", tolerance: 0.01 },
            expected: { status: "unverifiable" }
        },
        {
            name: "Chronological Reversed - Contradicted",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 5 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "contradicted" }
        },
        {
            name: "Negative Baseline - RelativePercent",
            rows: [{ key: "a", value: -100 }, { key: "b", value: -50 }],
            claim: { kind: "change", from: "a", to: "b", mode: "relativePercent", expected: 50, unit: "percent", tolerance: 0.01 },
            expected: { status: "unverifiable" }
        },
        {
            name: "Invalid Unit - Unverifiable",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 15 }],
            claim: { kind: "change", from: "a", to: "b", mode: "absolute", expected: 5, unit: "invalid", tolerance: 0.01 },
            expected: { status: "unverifiable" }
        },
        {
            name: "Invalid Tolerance - Unverifiable",
            rows: [{ key: "a", value: 10 }, { key: "b", value: 15 }],
            claim: { kind: "change", from: "a", to: "b", mode: "absolute", expected: 5, unit: "number", tolerance: 1.5 },
            expected: { status: "unverifiable" }
        },
        {
            name: "Sparse Array - Unverifiable",
            rows: [null, { key: "a", value: 1 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Large Array (>200) - Unverifiable",
            rows: Array.from({ length: 201 }, (_, i) => ({ key: `k${i}`, value: i })),
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Immutability - Input Preservation",
            rows: [{ key: "a", value: 1 }, { key: "b", value: 2 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "supported" }
        },
        {
            name: "Frozen Object - Immutability",
            rows: Object.freeze([{ key: "a", value: 1 }, { key: "b", value: 2 }]),
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "supported" }
        },
        {
            name: "No Accessors - Plain Objects",
            rows: [{ key: "a", value: 1 }, { key: "b", value: 2 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "supported" }
        },
        {
            name: "Empty Row Key - Unverifiable",
            rows: [{ key: "", value: 1 }],
            claim: { kind: "strictlyIncreasing" },
            expected: { status: "unverifiable" }
        },
        {
            name: "Invalid Claim Type - Unverifiable",
            rows: [{ key: "a", value: 1 }, { key: "b", value: 2 }],
            claim: { kind: "nonExistent" },
            expected: { status: "unverifiable" }
        }
    ];
let passed=0;
for (const test of tests) {
 const snapshot=structuredClone(test.rows);
 const result=auditClaim(test.rows,test.claim);
 assert.equal(result.status,test.expected.status,test.name);
 assert.deepEqual(test.rows,snapshot,test.name+' input mutated');
 passed++;
}
console.log('PASS adapted Gemma 05 fixtures',passed,'named cases');
