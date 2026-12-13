"""Conservative offline screening from measured evidence only."""

from forgemind.domain.models import Claim, Diagnosis, DiagnosticHypothesis


def screen(record):
    data = record.values
    observations = []
    missing = ["Service history and an independent inspection are unavailable."]
    refs = [record.id]

    def claim(text):
        return Claim(text=text, evidence_ids=refs)

    if "mean_residual" in data:
        residual, cutoff = data["mean_residual"], data["model"]["lower_limit"]
        if data["low_flow"]:
            cause = "pump_leakage"
            text = "Possible internal pump leakage. Valve behaviour or a different operating regime could also reduce flow."
            observations.append(
                claim(
                    f"Mean flow was {abs(residual):.3f} L/min below the pressure model. The reference allows a deficit of {abs(cutoff):.3f} L/min."
                )
            )
        else:
            cause = "normal"
            text = "No unusual flow deficit in the sampled intervals. Other faults remain possible."
        confidence = f"Measured flow averaged {data['mean_flow']:.3f} L/min against {data['mean_expected']:.3f} L/min expected. Cooler changes can invalidate this model."
        if "local_count" in data["model"]:
            model = data["model"]
            confidence += f" Calibration used {model['local_count']} nearby reference cycles at a measured {model['temperature']:.2f} °C."
    else:
        changes = data["trends"]
        rising = {key for key, v in changes.items() if v["direction"] == "rising"}
        falling = {key for key, v in changes.items() if v["direction"] == "falling"}
        high = set(data["channels"])
        for key in sorted(high | rising | falling):
            observation = f"{key.capitalize()} exceeded its reference limit." if key in high else ""
            if key in rising | falling:
                v = changes[key]
                observation += f" {key.capitalize()} moved from {v['reference']} to {v['recent']} {data['units'][key]} on average."
            observations.append(claim(observation.strip()))
        confidence = "This screening assumes the first 16 readings are representative. The limits are synthetic and the trends are exploratory."
        signals = high | rising
        cause = "insufficient_evidence"
        text = "The readings do not isolate a cause."
        if data["missing"] or len(changes) < 5:
            missing.append(
                "Provide complete channels and at least 22 readings for trend comparison."
            )
        elif "pressure" in signals or falling - {"speed"}:
            missing.append("An independent reference measurement is needed.")
        elif {"power", "vibration"} <= signals:
            cause, text = (
                "misalignment",
                "Possible shaft misalignment. Vibration and power increased together.",
            )
        elif {"temperature", "vibration"} <= signals:
            cause, text = (
                "lubrication_failure",
                "Possible lubrication loss. Heat and vibration rose together, consistent with increased friction.",
            )
        elif signals == {"vibration"}:
            cause, text = (
                "bearing_degradation",
                "Bearing wear could explain the vibration rise. Alignment remains an alternative.",
            )
        elif signals == {"temperature"}:
            cause, text = (
                "cooling_degradation",
                "Reduced cooling could explain the temperature rise.",
            )
        elif not signals and not falling:
            cause, text = (
                "normal",
                "No sustained change or upper limit crossing detected in this window.",
            )
    return Diagnosis(
        observed_anomalies=observations,
        ranked_hypotheses=[
            DiagnosticHypothesis(cause=cause, text=text, confidence="low", evidence_ids=refs)
        ],
        contradictory_evidence=[],
        confidence_assessment=claim(confidence),
        recommended_actions=[]
        if cause in ("normal", "insufficient_evidence")
        else [claim("Request a simulated inspection to verify the suspected cause.")],
        missing_information=missing,
    )
