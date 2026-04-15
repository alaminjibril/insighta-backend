async function fetchEnrichmentData(name) {
    // We use Promise.all to call all three APIs at the exact same time
    const [genderizeRes, agifyRes, nationalizeRes] = await Promise.all([
        fetch(`https://api.genderize.io?name=${name}`),
        fetch(`https://api.agify.io?name=${name}`),
        fetch(`https://api.nationalize.io?name=${name}`)
    ]);

    // Convert all responses to JSON
    const genderize = await genderizeRes.json();
    const agify = await agifyRes.json();
    const nationalize = await nationalizeRes.json();

    // 1. Validation for Genderize Trigger Conditions
    if (genderize.gender === null || genderize.count === 0) {
        const err = new Error('Genderize returned an invalid response');
        err.statusCode = 502;
        throw err;
    }
    // 2. Validation for Agify Trigger Conditions
    if (agify.age === null) {
        const err = new Error('Agify returned an invalid response');
        err.statusCode = 502;
        throw err;
    }
    // 3. Validation for Nationalize Trigger Conditions
    if (!nationalize.country || nationalize.country.length === 0) {
        const err = new Error('Nationalize returned an invalid response');
        err.statusCode = 502;
        throw err;
    }

    // Classify Age Group
    let age_group = '';
    const age = agify.age;
    if (age <= 12) age_group = 'child';
    else if (age <= 19) age_group = 'teenager';
    else if (age <= 59) age_group = 'adult';
    else age_group = 'senior';

    // Get Nationality with highest probability
    // Reduce array looking for the item with max probability
    const bestCountry = nationalize.country.reduce((prev, current) => {
        return (prev.probability > current.probability) ? prev : current;
    });

    return {
        // We will pass uuidv7 ID and created_at at the profile creation step
        name: name.toLowerCase(),
        gender: genderize.gender,
        gender_probability: genderize.probability,
        sample_size: genderize.count,
        age: age,
        age_group: age_group,
        country_id: bestCountry.country_id,
        country_probability: bestCountry.probability
    };
}

module.exports = { fetchEnrichmentData };
