# Maintenance planning

Open **Planning** to compare four operating strategies over 1 to 30 days. Change assumptions to see costs update. Expand any bar for the amounts. **Export CSV** includes all twelve combinations of case and strategy with their inputs, even when only one case is on screen.

Select **Industrial validation** to [compare downtime estimates with recorded turbine stops](maintenance.md). The cost model uses illustrative prices that you can edit.

## Try a decision that changes

Select **Engine forecast** with the default settings. Simulated engine 24 at cycle 186 has an adaptive estimate of 24 remaining cycles. At four cycles per day it reaches that estimate after 144 hours. The comparison covers 168 hours.

1. Continuing incurs a €6,000 repair and loses 18 hours at €250 per hour. The total is €10,500.
2. Reducing usage by 15% delivers 23.8 cycles. This costs 25.2 equivalent hours of production, or €6,300.
3. Servicing at hour 96 costs €1,200 and loses four hours. The total is €2,200.
4. Reducing usage until service loses another 14.4 equivalent hours. The total is €5,800.

A service quote of €5,300 plus €1,000 in lost production ties the €6,300 alternative. Enter €5,301 to see reduced usage take the lead. Reset, then select **Late**. All 36 remaining cycles extend beyond the 28 cycles of demand, so continuing has zero incremental cost. The comparison assigns no value to remaining life at the end of the window. Extending the horizon can reverse a result.

## Model boundaries

**Digital twin** uses the last temperature sample of a reproducible sandbox window. **Compare maintenance costs** in the simulator carries the displayed settings, including seed and onset. Instrument drift and missing signals have no mechanical wear interpretation and are excluded. The default example starts with 70% bearing severity. A healthy simulation stays healthy.

For an active fault, the base rate is an assumed number of severity points per day at full load. Fast doubles the rate and slow halves it. At 85% load the modeled rate is 0.85 squared times the case rate. Reaching 100 points triggers a repair by convention. This threshold and growth law are illustrative. No field lifetime observations were used to fit them.

Each operating step lasts at most one hour and ends at an event boundary when needed. Power and steady housing temperature use the same equations as the simulator at the midpoint severity. Housing temperature approaches steady state with a 60 minute time constant. During a stop the machine draws zero power and cools toward 25 °C. Peak temperature includes the initial reading. The model clears the fault when work starts and returns to nominal load after downtime. All sandbox assets use the same synthetic equations.

**Engine forecast** calculates remaining cycles again from the selected engine, calibration and observation cycle using [Prognostics](prognostics.md). Early, central and late use the lower endpoint, median and upper endpoint. The assumed cycles per day convert operating cycles to elapsed hours continuously. Lower usage consumes fewer cycles per day. FD001 supplies no causal model for load changes or electricity pricing. The comparison excludes engine energy costs. Neither set of sensitivity cases assigns event probabilities.

## Cost accounting

The comparison starts at hour zero and excludes events exactly at the end. An event at the planned hour counts as a repair. An earlier repair cancels service. At most one intervention occurs, and restoration lasts through the rest of the window. Direct charges include parts and labor in full. Lost production counts only hours inside the window.

Use contribution per hour at full output before maintenance charges and any electricity priced separately. Output scales linearly with utilization. The model adds the following components, each rounded to cents.

1. The applicable service or repair charge.
2. Downtime multiplied by contribution per hour.
3. Operating hours at reduced output multiplied by the reduction fraction and contribution per hour.
4. Twin energy in kWh multiplied by the electricity rate.

Savings use continued operation in the same case as the baseline. For each feasible scheduled stop, the break even quote equals the cheapest cost without planned work less that stop's other costs. A negative value means even a zero quote costs more overall. A blank value means no planned stop occurs. These comparisons exclude safety, contractual constraints, residual asset value and repeat failures. The example prices are editable assumptions. No work orders or control commands are issued.

## Reproduction

The local endpoint accepts POST requests at `/api/v1/planning`. Example body for the engine comparison above

```json
{
  "source": {"kind": "engine", "engine": 24, "cycle": 186, "mode": "adaptive", "cycles_per_day": 4},
  "days": 7,
  "reduction": 15,
  "service_hour": 96,
  "planned_hours": 4,
  "repair_hours": 18,
  "planned_cost": 1200,
  "repair_cost": 6000,
  "margin_per_hour": 250
}
```

The response includes the resolved inputs and the three cases. The CSV uses euros for every monetary field, elapsed hours for event time and downtime, and equivalent full output hours for lost production. Run `pytest tests/test_planning.py` from the backend environment to check timing, costs, operating effects and request validation.
