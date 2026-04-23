const ISO_MAP = {
  AF: "Afghanistan", AL: "Albania", DZ: "Algeria", AO: "Angola", AR: "Argentina",
  AU: "Australia", AT: "Austria", AZ: "Azerbaijan", BD: "Bangladesh", BE: "Belgium",
  BJ: "Benin", BO: "Bolivia", BR: "Brazil", BF: "Burkina Faso", BI: "Burundi",
  CM: "Cameroon", CA: "Canada", CF: "Central African Republic", TD: "Chad", CL: "Chile",
  CN: "China", CO: "Colombia", CD: "DR Congo", CG: "Congo", CI: "Ivory Coast",
  HR: "Croatia", CU: "Cuba", CZ: "Czech Republic", DK: "Denmark", DO: "Dominican Republic",
  EC: "Ecuador", EG: "Egypt", SV: "El Salvador", ET: "Ethiopia", FI: "Finland",
  FR: "France", DE: "Germany", GH: "Ghana", GR: "Greece", GT: "Guatemala",
  GN: "Guinea", HT: "Haiti", HN: "Honduras", HU: "Hungary", IN: "India",
  ID: "Indonesia", IQ: "Iraq", IE: "Ireland", IL: "Israel", IT: "Italy",
  JP: "Japan", JO: "Jordan", KZ: "Kazakhstan", KE: "Kenya", KW: "Kuwait",
  LA: "Laos", LB: "Lebanon", LY: "Libya", MG: "Madagascar", MW: "Malawi",
  MY: "Malaysia", ML: "Mali", MX: "Mexico", MA: "Morocco", MZ: "Mozambique",
  MM: "Myanmar", NP: "Nepal", NL: "Netherlands", NZ: "New Zealand", NI: "Nicaragua",
  NE: "Niger", NG: "Nigeria", NO: "Norway", OM: "Oman", PK: "Pakistan",
  PA: "Panama", PY: "Paraguay", PE: "Peru", PH: "Philippines", PL: "Poland",
  PT: "Portugal", RO: "Romania", RU: "Russia", RW: "Rwanda", SA: "Saudi Arabia",
  SN: "Senegal", RS: "Serbia", SL: "Sierra Leone", SO: "Somalia", ZA: "South Africa",
  SS: "South Sudan", ES: "Spain", LK: "Sri Lanka", SD: "Sudan", SE: "Sweden",
  CH: "Switzerland", SY: "Syria", TW: "Taiwan", TZ: "Tanzania", TH: "Thailand",
  TG: "Togo", TN: "Tunisia", TR: "Turkey", UG: "Uganda", UA: "Ukraine",
  AE: "United Arab Emirates", GB: "United Kingdom", US: "United States",
  UY: "Uruguay", UZ: "Uzbekistan", VE: "Venezuela", VN: "Vietnam",
  YE: "Yemen", ZM: "Zambia", ZW: "Zimbabwe"
};

async function fetchEnrichmentData(name) {
    const [genderizeRes, agifyRes, nationalizeRes] = await Promise.all([
        fetch(`https://api.genderize.io?name=${name}`),
        fetch(`https://api.agify.io?name=${name}`),
        fetch(`https://api.nationalize.io?name=${name}`)
    ]);

    const genderize = await genderizeRes.json();
    const agify = await agifyRes.json();
    const nationalize = await nationalizeRes.json();

    if (genderize.gender === null || genderize.count === 0) {
        const err = new Error('Genderize returned an invalid response');
        err.statusCode = 502;
        throw err;
    }
    if (agify.age === null) {
        const err = new Error('Agify returned an invalid response');
        err.statusCode = 502;
        throw err;
    }
    if (!nationalize.country || nationalize.country.length === 0) {
        const err = new Error('Nationalize returned an invalid response');
        err.statusCode = 502;
        throw err;
    }

    let age_group = '';
    const age = agify.age;
    if (age <= 12) age_group = 'child';
    else if (age <= 19) age_group = 'teenager';
    else if (age <= 59) age_group = 'adult';
    else age_group = 'senior';

    const bestCountry = nationalize.country.reduce((prev, current) => {
        return (prev.probability > current.probability) ? prev : current;
    });

    const country_id = bestCountry.country_id;
    const country_name = ISO_MAP[country_id] || country_id;

    return {
        name: name.toLowerCase(),
        gender: genderize.gender,
        gender_probability: genderize.probability,
        sample_size: genderize.count,
        age: age,
        age_group: age_group,
        country_id: country_id,
        country_name: country_name,
        country_probability: bestCountry.probability
    };
}

module.exports = { fetchEnrichmentData };

