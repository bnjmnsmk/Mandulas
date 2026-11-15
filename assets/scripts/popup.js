const closeButton = document.getElementById('closeButton');
const popupPanel = document.getElementById('popup');
const popupImage = document.getElementById('popupImage');

window.addEventListener('load', () => {
    const img = new Image();

    img.onload = () => {
        popupImage.src = img.src; // reuse loaded image
        popupLoadingIn();
    };

    img.onerror = () => {
        console.log('No popup image found');
    };

    img.src = 'popup/popup.jpg';
});

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function popupLoadingIn(){
    await sleep(10);
    popupPanel.style.display = 'block';
    document.body.style.overflow = "hidden";
    popupPanel.style.height = `${document.body.offsetHeight}px`;
    popupPanel.style.width = `${document.body.offsetWidth}px`;

    popupImage.style.transform = 'scale(1)';
    popupPanel.style.backgroundColor = 'rgba(0,0,0,0.5)';
    popupPanel.style.backdropFilter = 'blur(2px)';
    await sleep (600);
    closeButton.style.color = 'rgba(255, 255, 255, 1)';

}


closeButton.addEventListener('click', async () => {
    popupImage.style.transform = 'scale(0)';
    popupPanel.style.backgroundColor = 'rgba(0,0,0,0)';
    closeButton.style.color = 'rgba(255, 255, 255, 0)';
    await sleep(500);
    popupPanel.style.display = 'none';
    document.body.style.overflow = "auto";


    // popupPanel.style.backroundColor = 'None';

})