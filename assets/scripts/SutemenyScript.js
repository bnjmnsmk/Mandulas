const SutiTablazat = document.querySelector(".SutemenyTablazat")

for (let i = 1; i <= 25; i++)
  {
    const Suti = document.createElement("div");
    Suti.dataset.index = i;
    Suti.textContent = ``;
    Suti.className = "Suti";

    const SutiNev = document.createElement("h4");
    const SutiKep = document.createElement("div");
    
    SutiNev.className = "SutiNev";
    SutiKep.classList = "SutiKep";

    SutiNev.textContent = ``

    SutiTablazat.appendChild(Suti);
    Suti.appendChild(SutiNev);
    Suti.appendChild(SutiKep);
}

const SHEET_ID = "1G8VnlmTF87HdlQhEfAv5coja0-G3Vr9EzkoiycO3md4";
const API_KEY = "AIzaSyBJo4vLPdjlTKgzjjkJiqmnnW8nFMxo7cs";
const RANGE = "A18:A42";
const url = `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${RANGE}?key=${API_KEY}`;

fetch(url)
  .then(res => res.json())
  .then(data => {
    const values = (data.values || []).flat();
    const cells = document.querySelectorAll(".Suti h4");
    const imageBox = document.querySelectorAll(".Suti div");

    cells.forEach((cell, index) => {
      
      const value = values[index];
      cell.textContent = value;

      const image = document.createElement("img");
      const imageSource = `assets/css/pictures/${index+1}.png`;
      
      image.src = imageSource;
      imageBox[index].appendChild(image);

      console.log(value);
      console.log(image.src);
    });
  })
  .catch(err => console.error(err));