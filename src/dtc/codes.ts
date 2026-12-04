import type { Cause, Confidence, DtcInfo, Severity } from './types';

/*
 * Plain-English explanations for codes a 2009 Ford Edge SEL (3.5L Duratec V6, 6F50 6-speed) is likely to show.
 *
 * Confidence on every cause:
 *   standard = what the SAE code definition itself says, true on any car
 *   likely   = widely reported for the 2007-2010 Edge / 3.5L, not checked against a Ford workshop manual
 *   guess    = a reasonable starting point; confirm before buying parts
 *
 * Bank / cylinder layout (3.5L in the Edge, engine sits sideways): bank 1 = cylinders 1-3, the REAR bank by the
 * windshield, partly under the intake plenum. Bank 2 = cylinders 4-6, the FRONT bank by the radiator. (likely)
 */

const s = (text: string): Cause => ({ text, confidence: 'standard' });
const l = (text: string): Cause => ({ text, confidence: 'likely' });
const g = (text: string): Cause => ({ text, confidence: 'guess' });

type Entry = Omit<DtcInfo, 'code'>;

const DRIVE: Record<Severity, string> = {
  info: 'Not a fault. Safe to drive.',
  low: 'Safe to drive. Fix when convenient.',
  medium: 'Drivable, but get it looked at in the next few weeks.',
  high: 'Get it checked soon. Avoid long trips and hard driving until then.',
  critical: 'Stop driving as soon as it is safe. Continuing can cause expensive damage.',
};

function e(title: string, plain: string, severity: Severity, causes: Cause[], extra: Partial<Entry> = {}): Entry {
  return { title, plain, severity, driving: DRIVE[severity], causes, ...extra };
}

const BANK1_REAR = 'Bank 1 is the rear row of cylinders (1, 2, 3) by the windshield.';
const BANK2_FRONT = 'Bank 2 is the front row of cylinders (4, 5, 6) by the radiator.';

function misfire(cyl: number): Entry {
  const rear = cyl <= 3;
  return e(
    `Cylinder ${cyl} misfire detected`,
    `Cylinder ${cyl} is not firing properly, so the engine shakes or stumbles. Unburned fuel can overheat and ruin the catalytic converter.`,
    'high',
    [
      s('Bad ignition coil or spark plug on that cylinder'),
      s('Fuel injector clogged or not opening'),
      s('Vacuum leak near that cylinder'),
      g('Low compression (worn valve or rings), less common'),
    ],
    {
      checks: [
        `Swap the cylinder ${cyl} coil with a neighbour. If the code moves to the other cylinder, the coil is bad.`,
        'Check when the plugs were last changed (Ford interval is about 100,000 miles).',
      ],
      edgeNote: rear
        ? l(`Cylinder ${cyl} is on the rear bank. Its coil and plug sit under the upper intake plenum, so a shop will charge more labour to reach it.`)
        : l(`Cylinder ${cyl} is on the front bank, which is easy to reach. Coil swapping takes a few minutes.`),
      driving: 'If the check engine light is FLASHING, slow down and stop driving: that means the misfire is bad enough to damage the catalytic converter. If it is steady, drive gently and get it fixed soon.',
    },
  );
}

export const CODES: Record<string, Entry> = {
  // ---- Fuel and air metering ----
  P0101: e('Mass air flow sensor range/performance', 'The sensor that measures air going into the engine is giving readings that do not make sense.', 'medium',
    [s('Dirty MAF sensor'), s('Air leak between the MAF and the throttle body'), l('Clogged or poorly seated air filter')],
    { checks: ['Clean the MAF with MAF-specific spray cleaner (about $10).', 'Check the intake hose clamps and for cracks in the rubber boot.'] }),
  P0102: e('Mass air flow sensor circuit low', 'The air flow sensor signal is too low, usually an electrical problem.', 'medium',
    [s('Unplugged or corroded MAF connector'), s('Failed MAF sensor'), s('Wiring damage')]),
  P0103: e('Mass air flow sensor circuit high', 'The air flow sensor signal is too high, usually an electrical problem.', 'medium',
    [s('Failed MAF sensor'), s('Wiring shorted to voltage')]),
  P0112: e('Intake air temperature sensor low', 'The intake air temperature reading is stuck very hot, which is usually a wiring short.', 'low',
    [s('Shorted IAT sensor or wiring'), l('On this engine the IAT is built into the MAF sensor')]),
  P0113: e('Intake air temperature sensor high', 'The intake air temperature reading is stuck very cold, which usually means an open circuit.', 'low',
    [s('Unplugged connector or broken wire'), l('Failed MAF/IAT sensor (one part on this engine)')]),
  P0117: e('Coolant temperature sensor low', 'The engine temperature sensor reads impossibly hot. It is most likely a wiring fault, but check the real temperature first.', 'medium',
    [s('Shorted coolant temperature sensor or wiring')]),
  P0118: e('Coolant temperature sensor high', 'The engine temperature sensor reads impossibly cold, usually an open circuit.', 'medium',
    [s('Unplugged connector or broken wire'), s('Failed sensor')]),
  P0125: e('Engine takes too long to warm up for fuel control', 'The engine is not getting warm enough, fast enough.', 'low',
    [s('Thermostat stuck open'), s('Low coolant'), s('Coolant temperature sensor fault')]),
  P0128: e('Coolant below thermostat temperature', 'The engine runs cooler than it should. Usually the thermostat is stuck open. Heater may blow lukewarm and fuel economy drops.', 'low',
    [s('Thermostat stuck open'), s('Low coolant level'), g('Coolant temperature sensor reading low')],
    { checks: ['With the engine cold, check the coolant level in the overflow tank.'],
      edgeNote: l('If coolant keeps going down with no visible leak, have the water pump checked. On the 3.5L it sits inside the engine, driven by the timing chain, and when its seal fails coolant can leak into the oil. Check the oil dipstick for a milky look.') }),
  P0171: e('System too lean, bank 1', `The engine is getting too much air or too little fuel on the rear cylinder bank. ${BANK1_REAR}`, 'medium',
    [s('Vacuum leak (cracked hose, intake gasket)'), s('Dirty MAF sensor reading low'), s('Weak fuel pump or clogged fuel filter'), l('Cracked PCV hose')],
    { checks: ['Listen for hissing at idle with the hood up.', 'Clean the MAF sensor.', 'Look at long term fuel trim in Live Data: above +10% at idle confirms lean.'],
      edgeNote: l('If you also have P0174 (both banks lean), look for something both banks share: MAF, PCV hose, or fuel pressure.') }),
  P0172: e('System too rich, bank 1', `The engine is getting too much fuel on the rear cylinder bank. ${BANK1_REAR}`, 'medium',
    [s('Leaking fuel injector'), s('MAF reading high'), s('Faulty upstream O2 sensor'), g('Fuel pressure too high')]),
  P0174: e('System too lean, bank 2', `The engine is getting too much air or too little fuel on the front cylinder bank. ${BANK2_FRONT}`, 'medium',
    [s('Vacuum leak'), s('Dirty MAF sensor'), s('Weak fuel delivery'), l('Cracked PCV hose')],
    { edgeNote: l('Lean on both banks (P0171 + P0174) on the 3.5L is commonly a vacuum leak at the PCV hose or intake, or a dirty MAF.') }),
  P0175: e('System too rich, bank 2', `The engine is getting too much fuel on the front cylinder bank. ${BANK2_FRONT}`, 'medium',
    [s('Leaking fuel injector'), s('MAF reading high'), s('Faulty upstream O2 sensor')]),

  // ---- Throttle / pedal (electronic throttle) ----
  P0121: e('Throttle position sensor range/performance', 'The throttle position readings disagree with what the computer expects.', 'high',
    [s('Faulty throttle body sensor'), s('Dirty throttle body'), s('Wiring fault')],
    { edgeNote: g('The Edge has an electronic throttle. If you also see a wrench light or the car will not rev above idle, it is in reduced power mode: get it checked before driving far.') }),
  P0122: e('Throttle position sensor circuit low', 'The throttle position signal is too low.', 'high', [s('Throttle body sensor or wiring fault')]),
  P0123: e('Throttle position sensor circuit high', 'The throttle position signal is too high.', 'high', [s('Throttle body sensor or wiring fault')]),
  P2101: e('Throttle actuator control motor range/performance', 'The motor that opens the throttle is not doing what the computer asks.', 'high',
    [s('Failing electronic throttle body'), s('Carbon build-up making the throttle stick'), s('Wiring/connector fault')],
    { driving: 'The car may go into limp mode with little power. Drive gently and get it checked soon.' }),
  P2111: e('Throttle actuator stuck open', 'The throttle is not closing like it should.', 'critical',
    [s('Sticking or failed throttle body'), s('Carbon build-up')],
    { driving: 'Engine speed may not drop when you let off the gas. Stop and have it checked before driving.' }),
  P2112: e('Throttle actuator stuck closed', 'The throttle is not opening like it should, so the car has very little power.', 'high',
    [s('Sticking or failed throttle body'), s('Carbon build-up')]),
  P2135: e('Throttle position sensors disagree', 'The two throttle position signals do not match each other. The car will likely go into reduced power mode.', 'high',
    [s('Failed electronic throttle body'), s('Wiring or connector fault'), l('Corroded throttle body connector')]),
  P2138: e('Accelerator pedal sensors disagree', 'The two gas pedal position signals do not match.', 'high',
    [s('Failed accelerator pedal sensor'), s('Wiring fault')]),

  // ---- O2 sensors ----
  P0131: e('O2 sensor low voltage, bank 1 sensor 1', `The front oxygen sensor on the rear bank reads constantly lean. ${BANK1_REAR}`, 'medium', [s('Failed O2 sensor'), s('Exhaust leak before the sensor'), s('Wiring fault')]),
  P0133: e('O2 sensor slow response, bank 1 sensor 1', 'The front oxygen sensor on the rear bank is lazy, typical of an old sensor.', 'low', [s('Aging O2 sensor'), g('Exhaust leak')]),
  P0135: e('O2 sensor heater circuit, bank 1 sensor 1', 'The heater inside the front oxygen sensor on the rear bank is not working.', 'low', [s('Failed O2 sensor (heater burned out)'), s('Blown fuse or wiring fault')]),
  P0141: e('O2 sensor heater circuit, bank 1 sensor 2', 'The heater inside the oxygen sensor after the catalytic converter (rear bank) is not working.', 'low', [s('Failed O2 sensor'), s('Wiring or fuse')]),
  P0151: e('O2 sensor low voltage, bank 2 sensor 1', `The front oxygen sensor on the front bank reads constantly lean. ${BANK2_FRONT}`, 'medium', [s('Failed O2 sensor'), s('Exhaust leak'), s('Wiring fault')]),
  P0153: e('O2 sensor slow response, bank 2 sensor 1', 'The front oxygen sensor on the front bank is lazy.', 'low', [s('Aging O2 sensor')]),
  P0155: e('O2 sensor heater circuit, bank 2 sensor 1', 'The heater inside the front oxygen sensor on the front bank is not working.', 'low', [s('Failed O2 sensor'), s('Wiring or fuse')]),
  P0161: e('O2 sensor heater circuit, bank 2 sensor 2', 'The heater inside the oxygen sensor after the catalytic converter (front bank) is not working.', 'low', [s('Failed O2 sensor'), s('Wiring or fuse')]),

  // ---- Ignition / misfire ----
  P0300: e('Random/multiple cylinder misfire', 'More than one cylinder is misfiring, or it moves around. The cause is usually something all cylinders share.', 'high',
    [s('Worn spark plugs'), s('Vacuum leak'), s('Low fuel pressure'), g('Bad gas')],
    { driving: 'If the check engine light is FLASHING, stop driving. If steady, drive gently and get it checked soon.',
      checks: ['Check the freeze frame: misfires only at high load point to plugs/coils; at idle point to vacuum leaks.'] }),
  P0301: misfire(1), P0302: misfire(2), P0303: misfire(3), P0304: misfire(4), P0305: misfire(5), P0306: misfire(6),
  P0316: e('Misfire detected on startup', 'The engine misfired in the first moments after starting.', 'medium',
    [s('Spark plugs or coils'), g('Coolant leaking into a cylinder (check for coolant loss)')]),
  P0325: e('Knock sensor circuit', 'The sensor that listens for engine knock is not reporting properly. The computer will play it safe and retard timing, costing some power.', 'low',
    [s('Failed knock sensor or wiring')], { edgeNote: g('On the 3.5L the knock sensor sits in the valley under the intake, so replacement is labour-heavy.') }),
  P0335: e('Crankshaft position sensor circuit', 'The computer lost the signal that tells it how fast and where the engine is turning. The engine may stall or not start.', 'critical',
    [s('Failed crankshaft position sensor'), s('Wiring damage'), g('Damaged reluctor ring')],
    { driving: 'The engine can die without warning. Avoid driving until it is fixed.' }),
  P0340: e('Camshaft position sensor circuit, bank 1', 'The cam sensor on the rear bank is not reporting. The car may be hard to start.', 'high', [s('Failed camshaft position sensor'), s('Wiring fault')]),
  P0345: e('Camshaft position sensor circuit, bank 2', 'The cam sensor on the front bank is not reporting. The car may be hard to start.', 'high', [s('Failed camshaft position sensor'), s('Wiring fault')]),

  // ---- Cam timing (VCT) ----
  P0011: e('Intake cam timing over-advanced, bank 1', 'The variable cam timing on the rear bank is not where the computer wants it.', 'medium',
    [s('Low or dirty engine oil'), s('Sticking VCT solenoid'), l('Stretched timing chain on higher mileage 3.5L engines')],
    { checks: ['Check the oil level and when it was last changed. Low or sludgy oil is the most common cause.'] }),
  P0012: e('Intake cam timing over-retarded, bank 1', 'The variable cam timing on the rear bank is stuck too far back.', 'medium',
    [s('Low or dirty engine oil'), s('Sticking VCT solenoid'), l('Worn timing chain or phaser')], { checks: ['Check the oil level and condition first.'] }),
  P0021: e('Intake cam timing over-advanced, bank 2', 'The variable cam timing on the front bank is not where the computer wants it.', 'medium',
    [s('Low or dirty engine oil'), s('Sticking VCT solenoid'), l('Stretched timing chain')], { checks: ['Check the oil level and condition first.'] }),
  P0022: e('Intake cam timing over-retarded, bank 2', 'The variable cam timing on the front bank is stuck too far back.', 'medium',
    [s('Low or dirty engine oil'), s('Sticking VCT solenoid'), l('Worn timing chain or phaser')], { checks: ['Check the oil level and condition first.'] }),

  // ---- Emissions ----
  P0401: e('EGR flow insufficient', 'Not enough exhaust gas is being recirculated back into the engine (an emissions system).', 'low',
    [s('Clogged EGR passages'), s('Failed EGR valve'), g('Failed EGR pressure sensor')]),
  P0420: e('Catalytic converter efficiency below threshold, bank 1', `The catalytic converter on the rear bank is not cleaning the exhaust well enough. ${BANK1_REAR}`, 'low',
    [s('Worn-out catalytic converter'), s('Lazy downstream O2 sensor'), s('Exhaust leak'), s('Past misfires that damaged the converter')],
    { checks: ['Fix any misfire codes first; they cause this one.'],
      edgeNote: l('On the 3.5L the bank 1 converter is built into the rear exhaust manifold, so replacing it is a bigger job than on most cars.') }),
  P0430: e('Catalytic converter efficiency below threshold, bank 2', `The catalytic converter on the front bank is not cleaning the exhaust well enough. ${BANK2_FRONT}`, 'low',
    [s('Worn-out catalytic converter'), s('Lazy downstream O2 sensor'), s('Exhaust leak')], { checks: ['Fix any misfire codes first.'] }),
  P0442: e('EVAP small leak detected', 'The fuel vapor system has a small leak. Nothing you would smell or notice while driving.', 'low',
    [s('Gas cap not sealing'), s('Cracked EVAP hose'), s('Leaking purge or vent valve')], { checks: ['Tighten or replace the gas cap (about $15), then drive a few days.'] }),
  P0443: e('EVAP purge valve circuit', 'The valve that draws fuel vapor into the engine has an electrical problem.', 'low', [s('Failed purge valve'), s('Wiring fault')]),
  P0446: e('EVAP vent control circuit', 'The fuel vapor system vent valve is not working.', 'low', [s('Failed or blocked canister vent valve'), g('Spider webs or debris in the vent near the fuel tank')]),
  P0455: e('EVAP large leak detected', 'The fuel vapor system has a big leak. Very often the gas cap is loose or missing.', 'low',
    [s('Gas cap loose, missing, or worn seal'), s('Disconnected EVAP hose'), s('Purge valve stuck open')], { checks: ['Make sure the gas cap clicks when tightened. Clear the code and see if it returns.'] }),
  P0456: e('EVAP very small leak detected', 'The fuel vapor system has a tiny leak.', 'low', [s('Gas cap seal'), s('Small cracked hose'), s('Purge or vent valve')], { checks: ['Replace the gas cap first; it is the cheapest fix.'] }),
  P0457: e('EVAP leak: fuel cap loose or off', 'The car thinks the gas cap was left loose or off.', 'low', [s('Gas cap not tightened after filling up'), s('Worn gas cap seal')],
    { checks: ['Tighten the cap until it clicks. The light can take several drives to go off on its own, or clear it here.'] }),
  P1450: e('Unable to bleed up fuel tank vacuum (Ford)', 'The fuel vapor system could not release vacuum from the fuel tank.', 'low',
    [l('Blocked or stuck canister vent valve'), g('Kinked EVAP hose')]),

  // ---- Speed / idle / electrical ----
  P0500: e('Vehicle speed sensor', 'The computer is not getting a speed signal. The speedometer and shifting may act strange.', 'high',
    [s('Failed speed sensor'), s('Wiring fault'), g('ABS wheel speed sensor fault (the Edge can share speed data with ABS)')]),
  P0506: e('Idle speed lower than expected', 'The engine idles lower than it should and may feel rough or stall.', 'low', [s('Dirty throttle body'), s('Vacuum leak')], { checks: ['Clean the throttle body.'] }),
  P0507: e('Idle speed higher than expected', 'The engine idles higher than it should.', 'low', [s('Vacuum leak'), s('Dirty throttle body')]),
  P0562: e('System voltage low', 'The computer saw low battery voltage. Other odd warnings can come with it.', 'medium',
    [s('Weak battery'), s('Failing alternator'), s('Loose or corroded battery terminals')], { checks: ['Check battery voltage in Live Data: about 12.6 V engine off, 13.5-14.7 V running.'] }),
  P0563: e('System voltage high', 'The charging system voltage is too high, which can damage electronics.', 'high', [s('Failed alternator voltage regulator')]),
  P0603: e('Computer memory error (keep-alive memory)', 'The engine computer lost its saved learning. Often caused by a battery disconnect or weak battery.', 'low',
    [s('Battery was disconnected or went dead'), g('Failing engine computer (rare)')]),
  P0605: e('Computer internal error (ROM)', 'The engine computer found an error in its own memory.', 'high', [s('Engine computer fault'), g('Needs reprogramming or replacement')]),

  // ---- Transmission (6F50 6-speed) ----
  P0700: e('Transmission control system fault', 'The transmission has its own fault stored. This code is a pointer; the details live in the transmission module.', 'high',
    [s('Check for other transmission codes (P07xx)')], { edgeNote: g('Basic OBD-II may not show all transmission module details. A Ford-capable scanner can read them.') }),
  P0711: e('Transmission fluid temperature sensor range', 'The transmission fluid temperature reading does not make sense.', 'medium', [s('Failed sensor'), s('Low or burnt fluid')]),
  P0715: e('Transmission input speed sensor', 'The transmission cannot read its input speed, so shifts may be harsh or it may get stuck in one gear.', 'high', [s('Failed input speed sensor'), s('Wiring fault')]),
  P0717: e('Transmission input speed sensor, no signal', 'No signal from the transmission input speed sensor.', 'high', [s('Failed sensor'), s('Wiring fault')]),
  P0720: e('Transmission output speed sensor', 'The transmission cannot read its output speed.', 'high', [s('Failed output speed sensor'), s('Wiring fault')]),
  P0730: e('Incorrect gear ratio', 'The transmission is slipping or not in the gear it should be.', 'high', [s('Low or worn fluid'), s('Internal wear'), s('Shift solenoid fault')], { checks: ['Check transmission fluid level and smell (burnt smell is bad).'] }),
  P0731: e('Gear 1 incorrect ratio', 'First gear is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear'), s('Solenoid fault')]),
  P0732: e('Gear 2 incorrect ratio', 'Second gear is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear'), s('Solenoid fault')]),
  P0733: e('Gear 3 incorrect ratio', 'Third gear is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear'), s('Solenoid fault')]),
  P0734: e('Gear 4 incorrect ratio', 'Fourth gear is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear'), s('Solenoid fault')]),
  P0735: e('Gear 5 incorrect ratio', 'Fifth gear is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear'), s('Solenoid fault')]),
  P0736: e('Reverse incorrect ratio', 'Reverse is slipping.', 'high', [s('Low fluid'), s('Internal clutch wear')]),
  P0741: e('Torque converter clutch stuck off', 'The torque converter lock-up is not engaging, which costs fuel economy and adds heat.', 'medium', [s('Torque converter clutch solenoid'), s('Worn fluid'), s('Torque converter fault')]),
  P0750: e('Shift solenoid A', 'A transmission shift solenoid has an electrical problem.', 'high', [s('Failed solenoid'), s('Wiring fault')]),
  P0755: e('Shift solenoid B', 'A transmission shift solenoid has an electrical problem.', 'high', [s('Failed solenoid'), s('Wiring fault')]),
  P0760: e('Shift solenoid C', 'A transmission shift solenoid has an electrical problem.', 'high', [s('Failed solenoid'), s('Wiring fault')]),
  P0765: e('Shift solenoid D', 'A transmission shift solenoid has an electrical problem.', 'high', [s('Failed solenoid'), s('Wiring fault')]),
  P0868: e('Transmission line pressure low', 'Hydraulic pressure inside the transmission is low.', 'high', [s('Low fluid'), s('Pump or valve body wear')]),

  // ---- Ford-specific / informational ----
  P1000: e('OBD monitors not finished (Ford)', 'Not a fault. The car has not finished its self-tests since codes were cleared or the battery was disconnected. It clears itself after normal driving.', 'info', [l('Codes were recently cleared or the battery was disconnected')]),
  P1260: e('Theft detected, engine disabled (Ford)', 'The anti-theft system did not recognise the key, so it blocked starting.', 'medium', [l('Key chip not read: try the spare key'), g('Antenna ring around the ignition')]),
  P1299: e('Cylinder head overheat protection (Ford)', 'The engine got too hot and the computer cut power to protect it.', 'critical',
    [l('Low coolant'), l('Cooling fan not working'), l('Failed water pump or thermostat')],
    { driving: 'Pull over and turn the engine off. Do not drive until the overheating is fixed.' }),
  P0532: e('A/C refrigerant pressure sensor low', 'The A/C pressure reads low, so the A/C compressor will not turn on.', 'low', [s('Low refrigerant'), s('Failed pressure sensor or wiring')]),

  // ---- Network ----
  U0073: e('Communication bus off', 'The modules lost the shared network wiring that lets them talk.', 'high', [s('Wiring or connector fault on the CAN bus'), s('A failing module pulling the bus down')]),
  U0100: e('Lost communication with engine computer', 'A module could not talk to the engine computer.', 'high', [s('Low battery voltage'), s('Wiring/connector fault'), g('Engine computer fault')]),
  U0101: e('Lost communication with transmission module', 'A module could not talk to the transmission computer.', 'high', [s('Low battery voltage'), s('Wiring/connector fault')]),
  U0121: e('Lost communication with ABS module', 'A module could not talk to the anti-lock brakes. ABS and stability control may be off.', 'high', [s('Low battery voltage'), s('Wiring fault'), s('ABS module fault')]),
  U0155: e('Lost communication with instrument cluster', 'A module could not talk to the gauge cluster.', 'medium', [s('Low battery voltage'), s('Wiring fault')]),
};

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  standard: 'Standard meaning',
  likely: 'Common on this model',
  guess: 'Best guess',
};
