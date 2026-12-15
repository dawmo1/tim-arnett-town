// The mod shops' roll-up doors (modshop.js builds them; city/doors.js keeps street props and parked cars out of the
// way in front of them). Plain data, so the map tools can read it too.
// [name, door x, door z, outward heading (atan2 of the face's normal), 1 = its building is a region model]
// from `node tools/plan-modshops.mjs` (the door on the building's street side; of the 44 OSM shops one is a duplicate point)
export const MODSHOP_DOORS = [
  ['Arnett Auto', 0.8, -1403.6, 0], // West 16th Street
  ['Lindquist Ford', 8306.2, -3598.5, -0.81],
  ['Jiffy Tube', 6332.9, -3003, -0.79],
  ['Dale’s Service Center', -4543.2, -1620.8, 0.01], // West Locust Street
  ["Wes's Auto Body", -560.3, 210.3, -1.56], // Brown Street
  ['Precision Collision', -1122.5, 244.9, -0.01], // West 2nd Street
  ["Ricky's Auto Body", -25.7, 1702, -2.85], // 4th Avenue
  ['Trinity Automotive Repair', 8213.3, 1441.1, -0.01], // 5th Avenue
  ['Wally World Auto Care', 14684.6, 3249.6, 1.55],
  ['Camfield and Sons', 5331.7, 3253, 1.57], // 16th Street
  ['Goodnear Auto Service', 8263.2, 3689.4, 0.01],
  ['Mydas', 8744.1, 3766.2, 1.57],
  ['Tirestone', 311.8, -4136.4, -3.1],
  ['Calibur Collision', -141.1, -4376.8, 2.14],
  ['Discount Tim Tire', 4098, -6215, -3.12],
  ['Meanike', 4319.1, -4969.1, -1.18],
  ['Valvo-Lean', 7854.6, -3154.7, -1.58], // Devils Glen Road
  ['Jiffy Tube', 804.3, -5522.4, -1.44],
  ['Lujack Collision Center', -291.8, -3778.8, -1.58],
  ['Lujack Kia-Mazda Service', -125.8, -3691.4, 0],
  ['QC Auto Service', 0.5, -3934.8, -1.32], // Harrison Street
  ['Patriot Lincoln of Davenport', -300.6, -4147.6, 3.13],
  ['Valvo-Lean', -2787, -4074.6, -1.59],
  ['Complete Auto Care', -2077.2, -4056.3, 0],
  ['Discount Tim Tire', -3981.8, -4115, -1.57],
  ["Al's Transmission Services", -559.9, 156.6, -1.57], // Brown Street
  ['MD Auto Clinic', -3389.2, -1650.9, 3.14],
  ['Car-Why', 7786.3, -2938.3, 3.14],
  ['Tires Minus', 690.6, -4016, -3.09], // East Kimberly Road
  ['Duck Creek Tire', 8432.3, -3647.7, -1.04],
  ['Leclaire Auto Service', 19471.8, -9050.8, -1.56], // North Cody Road
  ['Automotive Central', -2837.7, -2561.9, -2.36],
  ["Monte's Brake and Alignment", -1707.1, -4089.4, -1.59],
  ['Wallicks Auto Repair', -2021.1, -1740.8, 3.11], // West Pleasant Street
  ['Tirestone', 5932.8, 6437.3, 3.14],
  ['Take 6 Oil Change', 8215.7, 5845.1, -0.16], // 41st Avenue Drive
  ['Safebite AutoGlass', 6736.1, 3435.1, 1.57], // 29th Street
  ["McCarty's Autopro", 18496.7, -5989.4, -3], // 2nd Avenue Frontage
  ['Take 6 Oil Change', 4350.9, 5836.4, 0], // 41st Avenue Drive
  ["George's Auto Service", 7.2, 1692.2, -2.86], // 4th Avenue
  ['Pro/Tech Auto Body', 33874.6, 8458, -1.57, 1], // Hanford Street (Geneseo)
  ['Hodgson Auto Body Shop', 33960.2, 8435.6, 3.14, 1], // West Main Street (Geneseo)
  ["Pinks' Paint & Body", 33820, 8608, 1.54, 1], // Hanford Street (Geneseo)
  ['Tires Minus', 7514.8, 5768.3, 3.13], // 39th Avenue Drive
];
