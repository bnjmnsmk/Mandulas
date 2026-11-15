// For creating the 6x5 grid with data indexes
const days = [
    document.querySelector(".hetfo"),
    document.querySelector(".kedd"),
    document.querySelector(".szerda"),
    document.querySelector(".csutortok"),
    document.querySelector(".pentek")
];

days.forEach(day =>{
    for (let i = 0; i < 18; i++){
        const cell = document.createElement("div")
        cell.dataset.index = i
        cell.textContent = ""
        day.appendChild(cell);
    }
})

const SHEET_ID = "1G8VnlmTF87HdlQhEfAv5coja0-G3Vr9EzkoiycO3md4";
const API_KEY = "AIzaSyBJo4vLPdjlTKgzjjkJiqmnnW8nFMxo7cs";
const RANGES = [
    "A2:B9",
    "C2:D9",
    "E2:F9",
    "G2:H9",
    "I2:J9"
];

const divs = [
    ".hetfo div",
    ".kedd div",
    ".szerda div",
    ".csutortok div",
    ".pentek div"
]

RANGES.forEach((range, i) => {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${range}?key=${API_KEY}`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            const values = (data.values || []).flat(); // flatten 2D array
            const cells = document.querySelectorAll(divs[i]);

            cells.forEach((cell, index) => {
                const value = values[index];
                cell.textContent = value === "-" ? "" : (value ?? "");
            });
        })
        .catch(err => console.error(err));
});

