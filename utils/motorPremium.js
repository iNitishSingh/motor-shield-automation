// =====================================================================
// TEST ORACLE: calculates the EXPECTED Motor premium (BRD v1.2, section 3).
// Written from the requirement, NOT copied from the app, so a bug in the
// app cannot hide inside our expected values.
// =====================================================================

// Round to 2 decimals: 2950.004 -> 2950, 2767.6799 -> 2767.68
const round2 = (n) => Math.round(n * 100) / 100;

const TP_PREMIUM = 3416;          // third-party premium, fixed by the BRD
const ZERO_DEP_RATE = 0.15;       // zero depreciation = 15% of own damage
const GST_RATE = 0.18;            // 18% GST on net premium

// Own-damage rate (% of IDV) by vehicle age
function odRate(vehicleAge) {
  if (vehicleAge <= 1) return 3.0;
  if (vehicleAge <= 3) return 2.6;
  if (vehicleAge <= 5) return 2.2;
  return 1.8;
}

// motor = { idv: 500000, vehicleAge: 2, ncb: 20, zeroDep: true }
function expectedMotorPremium({ idv, vehicleAge, ncb, zeroDep }) {
  const odPremium = round2((idv * odRate(vehicleAge)) / 100);
  const zeroDepPremium = zeroDep ? round2(odPremium * ZERO_DEP_RATE) : 0;
  const ncbDiscount = round2(((odPremium + zeroDepPremium) * ncb) / 100);
  const tpPremium = TP_PREMIUM;
  const netPremium = round2(odPremium + zeroDepPremium - ncbDiscount + tpPremium);
  const gst = round2(netPremium * GST_RATE);
  const totalPremium = round2(netPremium + gst);

  return { odPremium, zeroDepPremium, ncbDiscount, tpPremium, netPremium, gst, totalPremium };
}

module.exports = { expectedMotorPremium };
