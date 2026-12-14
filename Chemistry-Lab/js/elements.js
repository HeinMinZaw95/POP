export const SHELL_NAMES = ['K (n=1)', 'L (n=2)', 'M (n=3)', 'N (n=4)', 'O (n=5)', 'P (n=6)', 'Q (n=7)'];

export function getShellLabel(index, subshells = [], lang = 'en') {
  const kLabel = SHELL_NAMES[index] || `Shell n=${index + 1}`;
  const sub = subshells[index];
  const prefix = lang === 'mm' ? `အလွှာ ${kLabel}` : kLabel;
  return sub ? `${prefix} · ${sub}` : prefix;
}

export const CATEGORY_META = {
  nonmetal: {
    en: 'Nonmetal',
    mm: 'အသတ္တု (Nonmetal)',
    descEn: 'Tends to gain or share electrons; poor electrical/thermal conductor.',
    descMm: 'Electron လက်ခံရန် သို့မဟုတ် မျှဝေရန် လွယ်ကူပြီး လျှပ်စစ်နှင့် အပူကူးပြောင်းမှု နည်းပါသည်။'
  },
  noble: {
    en: 'Noble Gas',
    mm: 'နိုဘယ်လ်ဓာတ်ငွေ့ (Noble Gas)',
    descEn: 'Full valence shell makes it chemically very stable and unreactive.',
    descMm: 'အပြင်ဆုံး Electron အလွှာ ပြည့်ဝနေသဖြင့် ဓာတ်ပြုမှု အလွန်နည်းပြီး တည်ငြိမ်ပါသည်။'
  },
  alkali: {
    en: 'Alkali Metal',
    mm: 'အယ်လ်ကာလီ သတ္တု (Alkali Metal)',
    descEn: 'Has 1 valence electron; soft and highly reactive metal.',
    descMm: 'အပြင်ဆုံးအလွှာတွင် Electron ၁ လုံးသာ ရှိပြီး ပျော့ပျောင်းကာ ဓာတ်ပြုအား အလွန်ပြင်းပါသည်။'
  },
  alkaline: {
    en: 'Alkaline Earth',
    mm: 'အယ်လ်ကာလိုင်းမြေ သတ္တု',
    descEn: 'Has 2 valence electrons; reactive metal with higher melting point than alkali metals.',
    descMm: 'အပြင်ဆုံးအလွှာတွင် Electron ၂ လုံး ရှိပြီး သတ္တုဓာတ်ပြုမှု ရှိပါသည်။'
  },
  metalloid: {
    en: 'Metalloid',
    mm: 'သတ္တုတု (Metalloid)',
    descEn: 'Intermediate properties between metals and nonmetals; useful in semiconductors.',
    descMm: 'သတ္တုနှင့် အသတ္တု ဂုဏ်သတ္တိ နှစ်မျိုးစပ် ဖြစ်ပြီး semiconductor များတွင် အသုံးဝင်ပါသည်။'
  },
  metal: {
    en: 'Metal',
    mm: 'သတ္တု (Metal)',
    descEn: 'Conducts heat and electricity well, malleable, and ductile.',
    descMm: 'အပူနှင့် လျှပ်စစ်ကို ကောင်းစွာ ကူးပြောင်းနိုင်ပြီး ပုံသွင်းရ လွယ်ကူပါသည်။'
  }
};

const KNOWN_STABLE_MASS = {
  1: [1, 2],
  2: [3, 4],
  3: [6, 7],
  4: [9],
  5: [10, 11],
  6: [12, 13],
  7: [14, 15],
  8: [16, 17, 18],
  9: [19],
  10: [20, 21, 22],
  11: [23],
  12: [24, 25, 26],
  13: [27],
  14: [28, 29, 30],
  15: [31],
  16: [32, 33, 34, 36],
  17: [35, 37],
  18: [36, 38, 40],
  19: [39, 41],
  20: [40, 42, 43, 44, 46, 48],
  21: [45],
  22: [46, 47, 48, 49, 50],
  23: [51],
  24: [52, 53, 54],
  25: [55],
  26: [54, 56, 57, 58],
  27: [59],
  28: [58, 60, 61, 62, 64],
  29: [63, 65],
  30: [64, 66, 67, 68, 70],
  47: [107, 109],
  50: [112, 114, 115, 116, 117, 118, 119, 120, 122, 124],
  79: [197],
  80: [196, 198, 199, 200, 201, 202, 204],
  82: [204, 206, 207, 208]
};

export function evaluateNuclideStability(z, n, lang = 'en') {
  const a = z + n;
  if (z <= 0) {
    return {
      status: lang === 'mm' ? 'Nucleus မရှိသေးပါ' : 'Unbound',
      stable: false,
      note: lang === 'mm'
        ? 'Proton အရေအတွက် 0 ဖြစ်နေသဖြင့် bound atom nucleus မဖွဲ့စည်းနိုင်ပါ။'
        : 'No protons present to form a bound nucleus.'
    };
  }
  const known = KNOWN_STABLE_MASS[z];
  if (known) {
    if (known.includes(a)) {
      return {
        status: lang === 'mm' ? 'တည်ငြိမ်သော Isotope' : 'Stable Nuclide',
        stable: true,
        note: lang === 'mm'
          ? `ဒြပ်ထုကိန်း A=${a} သည် တည်ငြိမ်သော isotope ဖြစ်ပြီး proton နှင့် neutron ဟန်ချက်ညီပါသည်။`
          : `Known stable isotope (${a} nucleons) with balanced p⁺/n⁰ binding.`
      };
    }
    const nearest = known.reduce((prev, curr) => (Math.abs(curr - a) < Math.abs(prev - a) ? curr : prev), known[0]);
    const diff = a - nearest;
    return {
      status: diff > 0
        ? (lang === 'mm' ? 'မတည်ငြိမ်ပါ (Neutron ပိုနေသည်)' : 'Unstable (Neutron-Rich)')
        : (lang === 'mm' ? 'မတည်ငြိမ်ပါ (Neutron လိုနေသည်)' : 'Unstable (Proton-Rich)'),
      stable: false,
      note: diff > 0
        ? (lang === 'mm'
          ? `တည်ငြိမ်သော A=${nearest} ထက် nucleon +${diff} ပိုနေသဖြင့် neutron ထုတ်လွှတ်ခြင်း သို့မဟုတ် β⁻ decay ဖြစ်နိုင်ပါသည်။`
          : `Excess neutrons (+${diff} vs nearest stable A=${nearest}); tends toward β⁻ decay or neutron emission.`)
        : (lang === 'mm'
          ? `တည်ငြိမ်သော A=${nearest} ထက် nucleon ${diff} လျော့နေသဖြင့် မတည်ငြိမ်မှု ဖြစ်စေနိုင်ပါသည်။`
          : `Neutron deficit (${diff} vs nearest stable A=${nearest}); tends toward β⁺ decay or electron capture.`)
    };
  }

  const idealN = z <= 20 ? z : Math.round(z * 1.32);
  const deltaN = n - idealN;
  if (z > 83) {
    return {
      status: lang === 'mm' ? 'ရေဒီယိုသတ္တိကြွ (လေးလံသော Nucleus)' : 'Radioactive (Heavy)',
      stable: false,
      note: lang === 'mm'
        ? 'Proton အရေအတွက် များပြား (Z > 83) သဖြင့် α / β decay ဖြစ်စဉ်များ ဖြစ်ပွားနိုင်ပါသည်။'
        : 'Heavy nucleus (Z > 83); undergoes α / β / spontaneous fission decay.'
    };
  }
  if (Math.abs(deltaN) <= 1 && n > 0) {
    return {
      status: lang === 'mm' ? 'တည်ငြိမ်မှုဇုန်အတွင်း ရှိသည်' : 'Near Stability Band',
      stable: true,
      note: lang === 'mm'
        ? `Neutron နှင့် Proton အချိုး (N/Z = ${(n / z).toFixed(2)}) သည် တည်ငြိမ်သော အတိုင်းအတာအတွင်း ရှိပါသည်။`
        : `N/Z ratio (${(n / z).toFixed(2)}) sits close to the valley of stability.`
    };
  }
  return {
    status: deltaN > 0
      ? (lang === 'mm' ? 'မတည်ငြိမ်ပါ (Neutron များလွန်းသည်)' : 'Unstable (Neutron-Rich)')
      : (lang === 'mm' ? 'မတည်ငြိမ်ပါ (Neutron နည်းလွန်းသည်)' : 'Unstable (Neutron-Deficient)'),
    stable: false,
    note: deltaN > 0
      ? (lang === 'mm'
        ? `Neutron ပိုလျှံမှု (ΔN = +${deltaN}) ကြောင့် nucleus အတွင်း ဖိအားများပြီး ပိုနေသော neutron ကို ထုတ်လွှတ်နိုင်ပါသည်။`
        : `Neutron excess (ΔN = +${deltaN}) creates nuclear shell strain and β⁻ / neutron instability.`)
      : (lang === 'mm'
        ? `Neutron နည်းနေသဖြင့် (ΔN = ${deltaN}) proton အချင်းချင်း တွန်းကန်အား ပိုများလာပါသည်။`
        : `Neutron deficiency (ΔN = ${deltaN}) increases proton-proton repulsion.`)
  };
}

const RADIOACTIVE_Z = new Set([43, 61]);

export function isRadioactiveElement(el) {
  if (!el) return false;
  if (el.z === 29) return false;
  if (RADIOACTIVE_Z.has(el.z) || el.z >= 84) return true;
  const stab = evaluateNuclideStability(el.z, el.n, 'en');
  return !stab.stable;
}

const RAW_118 = [
  [1, 'H', 'Hydrogen', 'ဟိုက်ဒရိုဂျင်', 1, 1, 'nonmetal', 0, 1.008],
  [2, 'He', 'Helium', 'ဟီလီယမ်', 1, 18, 'noble', 2, 4.0026],
  [3, 'Li', 'Lithium', 'လီသီယမ်', 2, 1, 'alkali', 4, 6.94],
  [4, 'Be', 'Beryllium', 'ဘယ်ရီလီယမ်', 2, 2, 'alkaline', 5, 9.0122],
  [5, 'B', 'Boron', 'ဘိုရွန်', 2, 13, 'metalloid', 6, 10.81],
  [6, 'C', 'Carbon', 'ကာဗွန်', 2, 14, 'nonmetal', 6, 12.011],
  [7, 'N', 'Nitrogen', 'နိုက်ထရိုဂျင်', 2, 15, 'nonmetal', 7, 14.007],
  [8, 'O', 'Oxygen', 'အောက်ဆီဂျင်', 2, 16, 'nonmetal', 8, 15.999],
  [9, 'F', 'Fluorine', 'ဖလိုရင်း', 2, 17, 'nonmetal', 10, 18.998],
  [10, 'Ne', 'Neon', 'နီယွန်', 2, 18, 'noble', 10, 20.180],
  [11, 'Na', 'Sodium', 'ဆိုဒီယမ်', 3, 1, 'alkali', 12, 22.990],
  [12, 'Mg', 'Magnesium', 'မဂ္ဂနီဆီယမ်', 3, 2, 'alkaline', 12, 24.305],
  [13, 'Al', 'Aluminum', 'အလူမီနီယမ်', 3, 13, 'metal', 14, 26.982],
  [14, 'Si', 'Silicon', 'ဆီလီကွန်', 3, 14, 'metalloid', 14, 28.085],
  [15, 'P', 'Phosphorus', 'ဖော့စ်ဖရပ်စ်', 3, 15, 'nonmetal', 16, 30.974],
  [16, 'S', 'Sulfur', 'ဆာလ်ဖာ', 3, 16, 'nonmetal', 16, 32.06],
  [17, 'Cl', 'Chlorine', 'ကလိုရင်း', 3, 17, 'nonmetal', 18, 35.45],
  [18, 'Ar', 'Argon', 'အာဂွန်', 3, 18, 'noble', 22, 39.948],
  [19, 'K', 'Potassium', 'ပိုတက်စီယမ်', 4, 1, 'alkali', 20, 39.098],
  [20, 'Ca', 'Calcium', 'ကယ်လ်စီယမ်', 4, 2, 'alkaline', 20, 40.078],
  [21, 'Sc', 'Scandium', 'စကန်ဒီယမ်', 4, 3, 'metal', 24, 44.956],
  [22, 'Ti', 'Titanium', 'တိုက်တေနီယမ်', 4, 4, 'metal', 26, 47.867],
  [23, 'V', 'Vanadium', 'ဗနေဒီယမ်', 4, 5, 'metal', 28, 50.942],
  [24, 'Cr', 'Chromium', 'ခရိုမီယမ်', 4, 6, 'metal', 28, 51.996],
  [25, 'Mn', 'Manganese', 'မန်းဂနိစ်', 4, 7, 'metal', 30, 54.938],
  [26, 'Fe', 'Iron', 'သံ', 4, 8, 'metal', 30, 55.845],
  [27, 'Co', 'Cobalt', 'ကိုဘော့လ်', 4, 9, 'metal', 32, 58.933],
  [28, 'Ni', 'Nickel', 'နီကယ်', 4, 10, 'metal', 31, 58.693],
  [29, 'Cu', 'Copper', 'ကြေးနီ', 4, 11, 'metal', 34, 63.546],
  [30, 'Zn', 'Zinc', 'ဇင့်', 4, 12, 'metal', 35, 65.38],
  [31, 'Ga', 'Gallium', 'ဂယ်လီယမ်', 4, 13, 'metal', 39, 69.723],
  [32, 'Ge', 'Germanium', 'ဂျာမေနီယမ်', 4, 14, 'metalloid', 41, 72.630],
  [33, 'As', 'Arsenic', 'အာဆင်းနစ်', 4, 15, 'metalloid', 42, 74.922],
  [34, 'Se', 'Selenium', 'ဆီလီနီယမ်', 4, 16, 'nonmetal', 45, 78.971],
  [35, 'Br', 'Bromine', 'ဘရိုမင်း', 4, 17, 'nonmetal', 45, 79.904],
  [36, 'Kr', 'Krypton', 'ခရစ်ပတွန်', 4, 18, 'noble', 48, 83.798],
  [37, 'Rb', 'Rubidium', 'ရူဘီဒီယမ်', 5, 1, 'alkali', 48, 85.468],
  [38, 'Sr', 'Strontium', 'စထရွန်တီယမ်', 5, 2, 'alkaline', 50, 87.62],
  [39, 'Y', 'Yttrium', 'အစ်ထရီယမ်', 5, 3, 'metal', 50, 88.906],
  [40, 'Zr', 'Zirconium', 'ဇာကိုနီယမ်', 5, 4, 'metal', 51, 91.224],
  [41, 'Nb', 'Niobium', 'နီအိုဘီယမ်', 5, 5, 'metal', 52, 92.906],
  [42, 'Mo', 'Molybdenum', 'မိုလစ်ဘဒီနမ်', 5, 6, 'metal', 54, 95.95],
  [43, 'Tc', 'Technetium', 'တက်ခနီရှီယမ်', 5, 7, 'metal', 55, 98],
  [44, 'Ru', 'Ruthenium', 'ရူသီနီယမ်', 5, 8, 'metal', 57, 101.07],
  [45, 'Rh', 'Rhodium', 'ရိုဒီယမ်', 5, 9, 'metal', 58, 102.91],
  [46, 'Pd', 'Palladium', 'ပယ်လက်ဒီယမ်', 5, 10, 'metal', 60, 106.42],
  [47, 'Ag', 'Silver', 'ငွေ', 5, 11, 'metal', 61, 107.87],
  [48, 'Cd', 'Cadmium', 'ကက်ဒမီယမ်', 5, 12, 'metal', 64, 112.41],
  [49, 'In', 'Indium', 'အင်ဒီယမ်', 5, 13, 'metal', 66, 114.82],
  [50, 'Sn', 'Tin', 'သံဖြူ', 5, 14, 'metal', 69, 118.71],
  [51, 'Sb', 'Antimony', 'အန်တီမိုနီ', 5, 15, 'metalloid', 71, 121.76],
  [52, 'Te', 'Tellurium', 'တဲလူရီယမ်', 5, 16, 'metalloid', 76, 127.60],
  [53, 'I', 'Iodine', 'အိုင်အိုဒင်း', 5, 17, 'nonmetal', 74, 126.90],
  [54, 'Xe', 'Xenon', 'ဇီနွန်', 5, 18, 'noble', 77, 131.29],
  [55, 'Cs', 'Cesium', 'ဆီစီယမ်', 6, 1, 'alkali', 78, 132.91],
  [56, 'Ba', 'Barium', 'ဘေရီယမ်', 6, 2, 'alkaline', 81, 137.33],
  [57, 'La', 'Lanthanum', 'လန်သနမ်', 6, 3, 'metal', 82, 138.91],
  [58, 'Ce', 'Cerium', 'ဆီရီယမ်', 6, 4, 'metal', 82, 140.12],
  [59, 'Pr', 'Praseodymium', 'ပရာဆီအိုဒီမီယမ်', 6, 5, 'metal', 82, 140.91],
  [60, 'Nd', 'Neodymium', 'နီအိုဒီမီယမ်', 6, 6, 'metal', 84, 144.24],
  [61, 'Pm', 'Promethium', 'ပရိုမီသီယမ်', 6, 7, 'metal', 84, 145],
  [62, 'Sm', 'Samarium', 'ဆမေရီယမ်', 6, 8, 'metal', 88, 150.36],
  [63, 'Eu', 'Europium', 'ယူရိုပီယမ်', 6, 9, 'metal', 89, 151.96],
  [64, 'Gd', 'Gadolinium', 'ဂါဒိုလီနီယမ်', 6, 10, 'metal', 93, 157.25],
  [65, 'Tb', 'Terbium', 'တားဘီယမ်', 6, 11, 'metal', 94, 158.93],
  [66, 'Dy', 'Dysprosium', 'ဒစ်စ်ပရိုစီယမ်', 6, 12, 'metal', 97, 162.50],
  [67, 'Ho', 'Holmium', 'ဟိုလ်မီယမ်', 6, 13, 'metal', 98, 164.93],
  [68, 'Er', 'Erbium', 'အာဘီယမ်', 6, 14, 'metal', 99, 167.26],
  [69, 'Tm', 'Thulium', 'သူးလီယမ်', 6, 15, 'metal', 100, 168.93],
  [70, 'Yb', 'Ytterbium', 'အစ်တာဘီယမ်', 6, 16, 'metal', 103, 173.05],
  [71, 'Lu', 'Lutetium', 'လူတီရှီယမ်', 6, 17, 'metal', 104, 174.97],
  [72, 'Hf', 'Hafnium', 'ဟက်ဖနီယမ်', 6, 4, 'metal', 106, 178.49],
  [73, 'Ta', 'Tantalum', 'တန်တယ်လမ်', 6, 5, 'metal', 108, 180.95],
  [74, 'W', 'Tungsten', 'တန်စတင်', 6, 6, 'metal', 110, 183.84],
  [75, 'Re', 'Rhenium', 'ရီနီယမ်', 6, 7, 'metal', 111, 186.21],
  [76, 'Os', 'Osmium', 'အော့စ်မီယမ်', 6, 8, 'metal', 114, 190.23],
  [77, 'Ir', 'Iridium', 'အိုင်ရီဒီယမ်', 6, 9, 'metal', 115, 192.22],
  [78, 'Pt', 'Platinum', 'ပလက်တီနမ်', 6, 10, 'metal', 117, 195.08],
  [79, 'Au', 'Gold', 'ရွှေ', 6, 11, 'metal', 118, 196.97],
  [80, 'Hg', 'Mercury', 'ပြဒါး', 6, 12, 'metal', 121, 200.59],
  [81, 'Tl', 'Thallium', 'သယ်လီယမ်', 6, 13, 'metal', 123, 204.38],
  [82, 'Pb', 'Lead', 'ခဲ', 6, 14, 'metal', 125, 207.2],
  [83, 'Bi', 'Bismuth', 'ဘစ်စမတ်သ်', 6, 15, 'metal', 126, 208.98],
  [84, 'Po', 'Polonium', 'ပိုလိုနီယမ်', 6, 16, 'metalloid', 125, 209],
  [85, 'At', 'Astatine', 'အက်စတာတင်း', 6, 17, 'metalloid', 125, 210],
  [86, 'Rn', 'Radon', 'ရေဒွန်', 6, 18, 'noble', 136, 222],
  [87, 'Fr', 'Francium', 'ဖရန်စီယမ်', 7, 1, 'alkali', 136, 223],
  [88, 'Ra', 'Radium', 'ရေဒီယမ်', 7, 2, 'alkaline', 138, 226],
  [89, 'Ac', 'Actinium', 'အက်တီနီယမ်', 7, 3, 'metal', 138, 227],
  [90, 'Th', 'Thorium', 'သိုရီယမ်', 7, 4, 'metal', 142, 232.04],
  [91, 'Pa', 'Protactinium', 'ပရိုတက်တီနီယမ်', 7, 5, 'metal', 140, 231.04],
  [92, 'U', 'Uranium', 'ယူရေနီယမ်', 7, 6, 'metal', 146, 238.03],
  [93, 'Np', 'Neptunium', 'နက်ပကျွန်းနီယမ်', 7, 7, 'metal', 144, 237],
  [94, 'Pu', 'Plutonium', 'ပလူတိုနီယမ်', 7, 8, 'metal', 150, 244],
  [95, 'Am', 'Americium', 'အမေရီစီယမ်', 7, 9, 'metal', 148, 243],
  [96, 'Cm', 'Curium', 'ကျူရီယမ်', 7, 10, 'metal', 151, 247],
  [97, 'Bk', 'Berkelium', 'ဘာကီလီယမ်', 7, 11, 'metal', 150, 247],
  [98, 'Cf', 'Californium', 'ကယ်လီဖိုးနီးယမ်', 7, 12, 'metal', 153, 251],
  [99, 'Es', 'Einsteinium', 'အိုင်းစတိုင်းနီယမ်', 7, 13, 'metal', 153, 252],
  [100, 'Fm', 'Fermium', 'ဖာမီယမ်', 7, 14, 'metal', 157, 257],
  [101, 'Md', 'Mendelevium', 'မန်ဒယ်လီဗီယမ်', 7, 15, 'metal', 157, 258],
  [102, 'No', 'Nobelium', 'နိုဘီလီယမ်', 7, 16, 'metal', 157, 259],
  [103, 'Lr', 'Lawrencium', 'လောရန်စီယမ်', 7, 17, 'metal', 159, 266],
  [104, 'Rf', 'Rutherfordium', 'ရပ်သာဖို့ဒီယမ်', 7, 4, 'metal', 163, 267],
  [105, 'Db', 'Dubnium', 'ဒပ်ဘနီယမ်', 7, 5, 'metal', 163, 268],
  [106, 'Sg', 'Seaborgium', 'ဆီးဘော့ဂျီယမ်', 7, 6, 'metal', 163, 269],
  [107, 'Bh', 'Bohrium', 'ဘိုးရီယမ်', 7, 7, 'metal', 163, 270],
  [108, 'Hs', 'Hassium', 'ဟက်စီယမ်', 7, 8, 'metal', 169, 277],
  [109, 'Mt', 'Meitnerium', 'မိုက်တနီယမ်', 7, 9, 'metal', 169, 278],
  [110, 'Ds', 'Darmstadtium', 'ဒမ်စတက်တီယမ်', 7, 10, 'metal', 171, 281],
  [111, 'Rg', 'Roentgenium', 'ရွန်ဂျင်နီယမ်', 7, 11, 'metal', 171, 282],
  [112, 'Cn', 'Copernicium', 'ကိုပါနီစီယမ်', 7, 12, 'metal', 173, 285],
  [113, 'Nh', 'Nihonium', 'နီဟိုနီယမ်', 7, 13, 'metal', 173, 286],
  [114, 'Fl', 'Flerovium', 'ဖလာရိုဗီယမ်', 7, 14, 'metal', 175, 289],
  [115, 'Mc', 'Moscovium', 'မော်စကိုဗီယမ်', 7, 15, 'metal', 175, 290],
  [116, 'Lv', 'Livermorium', 'လစ်ဗာမိုရီယမ်', 7, 16, 'metal', 177, 293],
  [117, 'Ts', 'Tennessine', 'တင်နက်ဆင်း', 7, 17, 'metalloid', 177, 294],
  [118, 'Og', 'Oganesson', 'အိုဂါနက်ဆွန်', 7, 18, 'noble', 176, 294]
];

const AUFBAU = [
  ['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6],
  ['4s', 2], ['3d', 10], ['4p', 6], ['5s', 2], ['4d', 10],
  ['5p', 6], ['6s', 2], ['4f', 14], ['5d', 10], ['6p', 6],
  ['7s', 2], ['5f', 14], ['6d', 10], ['7p', 6]
];

const SUPERSCRIPTS = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
function toSup(n) {
  return String(n).split('').map((ch) => SUPERSCRIPTS[ch] || ch).join('');
}

const CONFIG_OVERRIDES = {
  24: [['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6], ['3d', 5], ['4s', 1]],
  29: [['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6], ['3d', 10], ['4s', 1]],
  47: [['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6], ['3d', 10], ['4s', 2], ['4p', 6], ['4d', 10], ['5s', 1]],
  79: [['1s', 2], ['2s', 2], ['2p', 6], ['3s', 2], ['3p', 6], ['3d', 10], ['4s', 2], ['4p', 6], ['4d', 10], ['5s', 2], ['5p', 6], ['4f', 14], ['5d', 10], ['6s', 1]]
};

function buildConfig(z) {
  let rem = z;
  const shellElectrons = [0, 0, 0, 0, 0, 0, 0];
  const shellSubs = [[], [], [], [], [], [], []];
  const flatTokens = [];
  const plan = CONFIG_OVERRIDES[z] || AUFBAU;

  for (const [orb, cap] of plan) {
    if (rem <= 0) break;
    const n = Number(orb[0]);
    const take = Math.min(rem, cap);
    rem -= take;
    shellElectrons[n - 1] += take;
    shellSubs[n - 1].push(`${orb}${toSup(take)}`);
    flatTokens.push(`${orb}${toSup(take)}`);
  }

  let lastIdx = shellElectrons.length - 1;
  while (lastIdx > 0 && shellElectrons[lastIdx] === 0) lastIdx--;

  const shells = shellElectrons.slice(0, lastIdx + 1);
  const subshells = shellSubs.slice(0, lastIdx + 1).map((arr) => arr.join(' '));
  return { shells, subshells, fullConfig: flatTokens.join(' ') };
}

export const ELEMENTS = RAW_118.map(([z, sym, name, nameMm, period, group, cat, n, mass]) => {
  const { shells, subshells, fullConfig } = buildConfig(z);
  const valence = shells[shells.length - 1] || 0;
  let gridRow = period;
  let gridCol = group;
  if (z >= 58 && z <= 71) {
    gridRow = 9;
    gridCol = 4 + (z - 58);
  } else if (z >= 90 && z <= 103) {
    gridRow = 10;
    gridCol = 4 + (z - 90);
  }
  return {
    z,
    sym,
    name,
    nameMm,
    period,
    group,
    gridRow,
    gridCol,
    cat,
    n,
    mass,
    valence,
    fullConfig,
    shells,
    subshells,
    summaryEn: `${name} (${sym}) has Z=${z}, standard N=${n}, ${shells.length} shell(s), and ${valence} valence electron(s).`,
    summaryMm: `${nameMm} (${sym}) တွင် Proton Z=${z}၊ ပုံမှန် Neutron N=${n}၊ Electron အလွှာ ${shells.length} ထပ်နှင့် အပြင်ဆုံးအလွှာ Electron ${valence} လုံး ရှိပါသည်။`
  };
});
