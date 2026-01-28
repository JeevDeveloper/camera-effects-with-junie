// DOM Elements
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const errorMessage = document.getElementById('error-message');
const filterButtons = document.querySelectorAll('.filter-btn');
const pixelateControls = document.getElementById('pixelate-controls');
const pixelSizeSlider = document.getElementById('pixel-size');
const pixelSizeValue = document.getElementById('pixel-size-value');
const halftoneControls = document.getElementById('halftone-controls');
const dotSizeSlider = document.getElementById('dot-size');
const dotSizeValue = document.getElementById('dot-size-value');

// Variables
let currentFilter = 'normal';
let stream = null;
let animationFrameId = null;
let pixelSize = 10; // Default pixel size
let dotSize = 5; // Default dot size for halftone

// Initialize the application
async function init() {
    try {
        // Request access to the user's camera
        stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user'
            },
            audio: false
        });

        // Set the video source to the camera stream
        video.srcObject = stream;

        // Wait for the video to be loaded
        video.onloadedmetadata = () => {
            // Set canvas dimensions to match video
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;

            // Start rendering the video with filters
            startRendering();
        };
    } catch (err) {
        // Display error message if camera access fails
        console.error('Error accessing camera:', err);
        errorMessage.textContent = 'Error accessing camera. Please make sure you have granted camera permissions.';
        errorMessage.style.display = 'block';
    }
}

// Start rendering the video with applied filters
function startRendering() {
    // Function to render a single frame
    function renderFrame() {
        // Draw the current video frame onto the canvas
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Apply the selected filter
        applyFilter(currentFilter);

        // Request the next animation frame
        animationFrameId = requestAnimationFrame(renderFrame);
    }

    // Start the rendering loop
    renderFrame();
}

// Apply the selected filter to the canvas
function applyFilter(filter) {
    // Get the image data from the canvas
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const w = canvas.width;
    const h = canvas.height;

    switch (filter) {
        case 'grayscale':
            for (let i = 0; i < data.length; i += 4) {
                const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
                data[i] = avg;     // Red
                data[i + 1] = avg; // Green
                data[i + 2] = avg; // Blue
            }
            break;

        case 'sepia':
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];

                data[i] = Math.min(255, (r * 0.393) + (g * 0.769) + (b * 0.189));     // Red
                data[i + 1] = Math.min(255, (r * 0.349) + (g * 0.686) + (b * 0.168)); // Green
                data[i + 2] = Math.min(255, (r * 0.272) + (g * 0.534) + (b * 0.131)); // Blue
            }
            break;

        case 'invert':
            for (let i = 0; i < data.length; i += 4) {
                data[i] = 255 - data[i];         // Red
                data[i + 1] = 255 - data[i + 1]; // Green
                data[i + 2] = 255 - data[i + 2]; // Blue
            }
            break;

        case 'saturate':
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];

                // Convert RGB to HSL
                const [h, s, l] = rgbToHsl(r, g, b);

                // Increase saturation
                const newS = Math.min(1, s * 1.8);

                // Convert back to RGB
                const [newR, newG, newB] = hslToRgb(h, newS, l);

                data[i] = newR;     // Red
                data[i + 1] = newG; // Green
                data[i + 2] = newB; // Blue
            }
            break;

        case 'blur':
            // Simple blur effect using CSS filter
            canvas.style.filter = 'blur(5px)';
            return; // Skip putting image data back

        case 'brightness':
            for (let i = 0; i < data.length; i += 4) {
                data[i] = Math.min(255, data[i] * 1.3);     // Red
                data[i + 1] = Math.min(255, data[i + 1] * 1.3); // Green
                data[i + 2] = Math.min(255, data[i + 2] * 1.3); // Blue
            }
            break;

        case 'contrast':
            const factor = 1.5; // Contrast factor
            for (let i = 0; i < data.length; i += 4) {
                data[i] = Math.min(255, 128 + factor * (data[i] - 128));     // Red
                data[i + 1] = Math.min(255, 128 + factor * (data[i + 1] - 128)); // Green
                data[i + 2] = Math.min(255, 128 + factor * (data[i + 2] - 128)); // Blue
            }
            break;

        case 'pixelate':
            // Pixelate effect
            const pSize = pixelSize;

            // Loop through the image in pixel size blocks
            for (let y = 0; y < h; y += pSize) {
                for (let x = 0; x < w; x += pSize) {
                    // Get the color of the first pixel in the block
                    const pixelIndex = (y * w + x) * 4;
                    const r = data[pixelIndex];
                    const g = data[pixelIndex + 1];
                    const b = data[pixelIndex + 2];

                    // Apply the same color to all pixels in the block
                    for (let blockY = 0; blockY < pSize && y + blockY < h; blockY++) {
                        for (let blockX = 0; blockX < pSize && x + blockX < w; blockX++) {
                            const blockIndex = ((y + blockY) * w + (x + blockX)) * 4;
                            data[blockIndex] = r;     // Red
                            data[blockIndex + 1] = g; // Green
                            data[blockIndex + 2] = b; // Blue
                        }
                    }
                }
            }
            break;

        case 'halftone':
            // Halftone effect
            // Store a copy of the original image data for brightness calculation
            const originalData = new Uint8ClampedArray(data);

            // Clear the canvas with white
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, w, h);

            const gridSize = dotSize * 2; // Space between dots
            const maxDotSize = dotSize * 2; // Maximum dot size

            // Draw dots based on brightness
            ctx.fillStyle = 'black';

            for (let y = 0; y < h; y += gridSize) {
                for (let x = 0; x < w; x += gridSize) {
                    // Calculate average brightness in this grid cell
                    let totalBrightness = 0;
                    let pixelCount = 0;

                    for (let gy = 0; gy < gridSize && y + gy < h; gy++) {
                        for (let gx = 0; gx < gridSize && x + gx < w; gx++) {
                            const index = ((y + gy) * w + (x + gx)) * 4;
                            // Calculate grayscale value from original RGB
                            const avg = (originalData[index] + originalData[index + 1] + originalData[index + 2]) / 3;
                            totalBrightness += avg;
                            pixelCount++;
                        }
                    }

                    const avgBrightness = pixelCount > 0 ? totalBrightness / pixelCount : 0;

                    // Calculate dot size based on darkness (inverse of brightness)
                    // Darker areas get larger dots
                    const darkness = 255 - avgBrightness;
                    const calculatedDotSize = (darkness / 255) * maxDotSize;

                    // Draw the dot
                    if (calculatedDotSize > 0) {
                        ctx.beginPath();
                        ctx.arc(
                            x + gridSize / 2, // Center X
                            y + gridSize / 2, // Center Y
                            calculatedDotSize / 2, // Radius
                            0, 
                            Math.PI * 2
                        );
                        ctx.fill();
                    }
                }
            }

            // Don't return early, let the animation loop continue
            break;

        case 'normal':
        default:
            // Reset any CSS filters
            canvas.style.filter = 'none';
            return; // Skip putting image data back for normal mode
    }

    // Put the modified image data back on the canvas
    ctx.putImageData(imageData, 0, 0);
}

// Helper function to convert RGB to HSL
function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0; // achromatic
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }

        h /= 6;
    }

    return [h, s, l];
}

// Helper function to convert HSL to RGB
function hslToRgb(h, s, l) {
    let r, g, b;

    if (s === 0) {
        r = g = b = l; // achromatic
    } else {
        const hue2rgb = (p, q, t) => {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1/6) return p + (q - p) * 6 * t;
            if (t < 1/2) return q;
            if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
            return p;
        };

        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;

        r = hue2rgb(p, q, h + 1/3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1/3);
    }

    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

// Event listener for filter buttons
filterButtons.forEach(button => {
    button.addEventListener('click', () => {
        // Remove active class from all buttons
        filterButtons.forEach(btn => btn.classList.remove('active'));

        // Add active class to clicked button
        button.classList.add('active');

        // Update current filter
        currentFilter = button.getAttribute('data-filter');

        // Reset CSS filters when changing filters
        canvas.style.filter = 'none';

        // Force redraw of the video frame to clear any previous filter effects
        // This ensures we don't keep the white background from halftone filter
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Show/hide filter controls
        pixelateControls.style.display = 'none';
        halftoneControls.style.display = 'none';

        if (currentFilter === 'pixelate') {
            pixelateControls.style.display = 'block';
        } else if (currentFilter === 'halftone') {
            halftoneControls.style.display = 'block';
        }
    });
});

// Event listener for pixel size slider
pixelSizeSlider.addEventListener('input', () => {
    pixelSize = parseInt(pixelSizeSlider.value);
    pixelSizeValue.textContent = pixelSize;
});

// Event listener for dot size slider
dotSizeSlider.addEventListener('input', () => {
    dotSize = parseInt(dotSizeSlider.value);
    dotSizeValue.textContent = dotSize;
});

// Clean up resources when the page is closed
window.addEventListener('beforeunload', () => {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }

    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
});

// Initialize the application when the page loads
window.addEventListener('load', init);
