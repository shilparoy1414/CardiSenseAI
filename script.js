function getVal(id) {
  return parseFloat(document.getElementById(id).value);
}

function predict() {

  // ── Validate all numeric fields ──────────────────────────────────────────
  const fields = ['st', 'qrs', 'pr', 'qt', 'troponin', 'ckmb', 'myoglobin', 'hr', 'age', 'bp_sys', 'bp_dia'];
  for (const f of fields) {
    const v = document.getElementById(f).value;
    if (v === '' || isNaN(parseFloat(v))) {
      alert('Please fill in all fields before predicting.');
      document.getElementById(f).focus();
      return;
    }
  }

  const chestPain = document.querySelector('input[name="chest_pain"]:checked');
  if (!chestPain) {
    alert('Please indicate whether chest pain is present.');
    return;
  }

  // ── Read input values ────────────────────────────────────────────────────
  const st        = getVal('st');
  const qrs       = getVal('qrs');
  const pr        = getVal('pr');
  const qt        = getVal('qt');
  const troponin  = getVal('troponin');
  const ckmb      = getVal('ckmb');
  const myoglobin = getVal('myoglobin');
  const hr        = getVal('hr');
  const age       = getVal('age');
  const bpSys     = getVal('bp_sys');
  const bpDia     = getVal('bp_dia');
  const hasPain   = chestPain.value === 'yes';

  // ── Formula ──────────────────────────────────────────────────────────────
  // Total Risk Score = (0.4 × Critical) + (0.3 × Secondary) + (0.2 × Vitals) + (0.1 × Symptoms)
  // Each component is averaged across its inputs and normalised to [0, 1].

  const factors = [];

  // CRITICAL (weight 0.4) — ST Elevation + Troponin I
  let stScore = 0;
  if      (st >= 2) { stScore = 1.0; factors.push('Significant ST elevation (' + st + ' mV)'); }
  else if (st >= 1) { stScore = 0.6; factors.push('Mild ST elevation (' + st + ' mV)'); }
  else if (st <  0) { stScore = 0.3; factors.push('ST depression detected (' + st + ' mV)'); }

  let tropScore = 0;
  if      (troponin >= 0.4)  { tropScore = 1.0; factors.push('Critical Troponin I (' + troponin + ' ng/mL)'); }
  else if (troponin >= 0.1)  { tropScore = 0.6; factors.push('Elevated Troponin I (' + troponin + ' ng/mL)'); }
  else if (troponin >= 0.04) { tropScore = 0.3; factors.push('Borderline Troponin I (' + troponin + ' ng/mL)'); }

  const Critical = (stScore + tropScore) / 2;  // avg of 2 → [0, 1]

  // SECONDARY (weight 0.3) — CK-MB + Myoglobin + QRS Duration
  let ckmbScore = 0;
  if      (ckmb >= 25) { ckmbScore = 1.0; factors.push('Critically elevated CK-MB (' + ckmb + ' ng/mL)'); }
  else if (ckmb >= 10) { ckmbScore = 0.6; factors.push('Elevated CK-MB (' + ckmb + ' ng/mL)'); }
  else if (ckmb >=  5) { ckmbScore = 0.3; factors.push('Borderline CK-MB (' + ckmb + ' ng/mL)'); }

  let myoScore = 0;
  if      (myoglobin >= 300) { myoScore = 1.0; factors.push('Critically elevated Myoglobin (' + myoglobin + ' ng/mL)'); }
  else if (myoglobin >= 150) { myoScore = 0.6; factors.push('Elevated Myoglobin (' + myoglobin + ' ng/mL)'); }
  else if (myoglobin >=  90) { myoScore = 0.3; factors.push('Borderline Myoglobin (' + myoglobin + ' ng/mL)'); }

  let qrsScore = 0;
  if      (qrs > 120) { qrsScore = 1.0; factors.push('Abnormal QRS duration (' + qrs + ' ms) — conduction issue'); }
  else if (qrs > 100) { qrsScore = 0.4; factors.push('Mildly prolonged QRS (' + qrs + ' ms)'); }

  const Secondary = (ckmbScore + myoScore + qrsScore) / 3;  // avg of 3 → [0, 1]

  // VITALS (weight 0.2) — Heart Rate + Age + Blood Pressure + QT + PR
  let hrScore = 0;
  if      (hr > 120 || hr < 50) { hrScore = 1.0; factors.push('Abnormal heart rate (' + hr + ' bpm)'); }
  else if (hr > 100 || hr < 60) { hrScore = 0.4; factors.push('Borderline heart rate (' + hr + ' bpm)'); }

  let ageScore = 0;
  if      (age >= 70) { ageScore = 1.0; factors.push('High-risk age group (' + age + ' yrs)'); }
  else if (age >= 55) { ageScore = 0.6; factors.push('Moderate-risk age (' + age + ' yrs)'); }
  else if (age >= 45) { ageScore = 0.3; }

  let bpScore = 0;
  if      (bpSys >= 180 || bpDia >= 110) { bpScore = 1.0; factors.push('Hypertensive crisis (' + bpSys + '/' + bpDia + ' mmHg)'); }
  else if (bpSys >= 140 || bpDia >=  90) { bpScore = 0.5; factors.push('High blood pressure (' + bpSys + '/' + bpDia + ' mmHg)'); }

  let qtScore = 0;
  if      (qt > 500) { qtScore = 1.0; factors.push('Critically prolonged QT (' + qt + ' ms)'); }
  else if (qt > 450) { qtScore = 0.5; factors.push('Prolonged QT interval (' + qt + ' ms)'); }

  let prScore = 0;
  if      (pr > 200) { prScore = 1.0; factors.push('Prolonged PR interval (' + pr + ' ms) — possible heart block'); }
  else if (pr < 120) { prScore = 0.5; factors.push('Short PR interval (' + pr + ' ms)'); }

  const Vitals = (hrScore + ageScore + bpScore + qtScore + prScore) / 5;  // avg of 5 → [0, 1]

  // SYMPTOMS (weight 0.1) — Chest Pain binary (1 = Yes, 0 = No)
  const Symptoms = hasPain ? 1.0 : 0.0;
  if (hasPain) factors.push('Chest pain reported');

  // FINAL FORMULA
  const score = (0.4 * Critical) + (0.3 * Secondary) + (0.2 * Vitals) + (0.1 * Symptoms);
  const pct   = Math.round(score * 100);

  // ── Risk Classification ──────────────────────────────────────────────────
  let cls, badge, desc;
  if (score >= 0.55 || (st >= 2 && troponin >= 0.4)) {
    cls   = 'red';
    badge = '🔴 RED — Emergency';
    desc  = 'High probability of acute myocardial infarction. Immediate emergency care is strongly indicated. Do not delay seeking medical attention.';
  } else if (score >= 0.28) {
    cls   = 'yellow';
    badge = '🟡 YELLOW — Warning';
    desc  = 'Borderline or rising markers detected. Close monitoring is recommended. Consult a cardiologist promptly for further evaluation.';
  } else {
    cls   = 'green';
    badge = '🟢 GREEN — Low Risk';
    desc  = 'Parameters appear within acceptable ranges. Routine follow-up with your physician is advised. Stay vigilant if symptoms persist.';
  }

  // ── Build result HTML ────────────────────────────────────────────────────
  const factorHtml = factors.length
    ? `<div class="result-factors"><strong>Contributing factors:</strong><ul>
        ${factors.map(f => `<li>${f}</li>`).join('')}
       </ul></div>`
    : '';

  const breakdownHtml = `
    <div class="result-breakdown">
      <strong>Score Breakdown:</strong>
      <table>
        <tr>
          <td>Critical (×0.4)</td>
          <td>${(Critical * 100).toFixed(1)}%</td>
          <td>→ ${(0.4 * Critical * 100).toFixed(1)}</td>
        </tr>
        <tr>
          <td>Secondary (×0.3)</td>
          <td>${(Secondary * 100).toFixed(1)}%</td>
          <td>→ ${(0.3 * Secondary * 100).toFixed(1)}</td>
        </tr>
        <tr>
          <td>Vitals (×0.2)</td>
          <td>${(Vitals * 100).toFixed(1)}%</td>
          <td>→ ${(0.2 * Vitals * 100).toFixed(1)}</td>
        </tr>
        <tr>
          <td>Symptoms (×0.1)</td>
          <td>${(Symptoms * 100).toFixed(1)}%</td>
          <td>→ ${(0.1 * Symptoms * 100).toFixed(1)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2"><strong>Total Risk Score</strong></td>
          <td><strong>${pct}%</strong></td>
        </tr>
      </table>
    </div>`;

  // ── Render result ────────────────────────────────────────────────────────
  const el = document.getElementById('result');
  el.className = cls;
  el.style.display = 'block';
  el.innerHTML = `
    <div class="result-badge">${badge}</div>
    <div class="result-score">Risk Score: ${pct}%</div>
    <div class="result-desc">${desc}</div>
    ${breakdownHtml}
    ${factorHtml}
  `;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
