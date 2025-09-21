// Vibration Dashboard JavaScript
class VibrationDashboard {
    constructor() {
        this.data = null;
        this.isPlaying = false;
        this.currentIndex = 0;
        this.playbackInterval = null;
        this.playbackSpeed = 1;
        this.sampleRate = 3; // 3 samples per second
        this.fftMode = 'live'; // 'live' or 'complete'
        this.completeFFTData = {}; // Store complete FFT data
        
        this.initializeEventListeners();
        this.initializeTabs();
    }

    initializeEventListeners() {
        // File upload
        const fileInput = document.getElementById('fileInput');
        const runButton = document.getElementById('runButton');
        
        fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
        runButton.addEventListener('click', () => this.runAnalysis());
        
        // Playback controls
        document.getElementById('playPauseBtn').addEventListener('click', () => this.togglePlayback());
        document.getElementById('stopBtn').addEventListener('click', () => this.stopPlayback());
        document.getElementById('resetBtn').addEventListener('click', () => this.resetPlayback());
        
        // Speed control
        document.getElementById('speedControl').addEventListener('change', (e) => {
            this.playbackSpeed = parseFloat(e.target.value);
            if (this.isPlaying) {
                this.stopPlayback();
                this.startPlayback();
            }
        });
        
        // Time slider
        document.getElementById('timeSlider').addEventListener('input', (e) => {
            if (!this.isPlaying) {
                const percentage = parseFloat(e.target.value);
                this.currentIndex = Math.floor((percentage / 100) * (this.data.length - 1));
                this.updateDials();
                this.updateTimeDisplay();
            }
        });
        
        // Threshold changes
        const thresholdInputs = document.querySelectorAll('.threshold-inputs input');
        thresholdInputs.forEach(input => {
            input.addEventListener('change', () => this.updateGaugeThresholds());
        });

        // FFT Mode Toggle
        const fftModeInputs = document.querySelectorAll('input[name="fftMode"]');
        fftModeInputs.forEach(input => {
            input.addEventListener('change', (e) => {
                this.fftMode = e.target.value;
                console.log('FFT Mode changed to:', this.fftMode);
                if (this.data) {
                    if (this.fftMode === 'complete') {
                        this.showCompleteFFT();
                    } else {
                        this.showLiveFFT();
                    }
                }
            });
        });
    }

    initializeTabs() {
        const tabButtons = document.querySelectorAll('.tab-btn');
        tabButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                const tabName = e.target.dataset.tab;
                this.switchTab(tabName);
            });
        });
    }

    switchTab(tabName) {
        // Remove active class from all tabs
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
        
        // Add active class to selected tab
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const fileName = document.getElementById('fileName');
        const fileSize = document.getElementById('fileSize');
        const fileInfo = document.getElementById('fileInfo');
        const runButton = document.getElementById('runButton');
        
        fileName.textContent = file.name;
        fileSize.textContent = `${(file.size / 1024).toFixed(1)} KB`;
        fileInfo.style.display = 'block';
        runButton.disabled = false;
        
        this.updateStatus('File uploaded, ready to run analysis');
    }

    async runAnalysis() {
        const fileInput = document.getElementById('fileInput');
        const file = fileInput.files[0];
        
        if (!file) return;
        
        this.showLoading(true);
        this.updateStatus('Processing data...');
        
        try {
            const csvText = await file.text();
            this.data = this.parseCSV(csvText);
            
            if (this.data.length === 0) {
                throw new Error('No valid data found in CSV file');
            }
            
            this.processData();
            this.showDashboard();
            this.initializeCharts();
            this.updateStatus('Analysis complete');
            
        } catch (error) {
            console.error('Error processing file:', error);
            this.updateStatus('Error processing file: ' + error.message);
        } finally {
            this.showLoading(false);
        }
    }

    parseCSV(csvText) {
        const lines = csvText.trim().split('\n');
        const data = [];
        
        for (let i = 1; i < lines.length; i++) { // Skip header
            const values = lines[i].split(',');
            if (values.length >= 3) {
                const x = parseFloat(values[0]);
                const y = parseFloat(values[1]);
                const z = parseFloat(values[2]);
                
                if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
                    data.push({ x, y, z });
                }
            }
        }
        
        return data;
    }

    processData() {
        // Add time and calculate resultant
        this.data.forEach((row, index) => {
            row.time = index / this.sampleRate;
            row.resultant = Math.sqrt(row.x * row.x + row.y * row.y + row.z * row.z);
        });
        
        // Setup time controls
        const timeSlider = document.getElementById('timeSlider');
        const totalTime = document.getElementById('totalTime');
        
        timeSlider.max = 100;
        timeSlider.value = 0;
        totalTime.textContent = `${(this.data.length / this.sampleRate).toFixed(1)}s`;
    }

    showDashboard() {
        document.getElementById('welcomeScreen').style.display = 'none';
        document.getElementById('dashboardTabs').style.display = 'flex';
        document.getElementById('controlsSection').style.display = 'block';
        document.getElementById('thresholdsSection').style.display = 'block';
    }

    initializeCharts() {
        this.createGauges();
        this.createFFTCharts();
        this.createTimelineChart();
        this.currentIndex = 0;
        this.updateDials();
        this.precomputeCompleteFFT(); // Precompute complete FFT data
        
        // Set initial mode based on radio button selection
        const selectedMode = document.querySelector('input[name="fftMode"]:checked');
        if (selectedMode) {
            this.fftMode = selectedMode.value;
        }
        
        // Show the appropriate FFT display
        if (this.fftMode === 'complete') {
            this.showCompleteFFT();
        } else {
            this.showLiveFFT();
        }
    }

    createGauges() {
        const gaugeConfig = {
            type: 'indicator',
            mode: 'gauge+number+delta',
            gauge: {
                axis: { range: [-30, 30] },
                bar: { color: '#1f77b4' },
                bgcolor: 'white',
                borderwidth: 2,
                bordercolor: '#ccc',
                steps: [
                    { range: [-5, 5], color: '#90EE90' },
                    { range: [-8, -5], color: '#FFD700' },
                    { range: [5, 8], color: '#FFD700' },
                    { range: [-12, -8], color: '#FF6B6B' },
                    { range: [8, 12], color: '#FF6B6B' },
                    { range: [-30, -12], color: '#DC143C' },
                    { range: [12, 30], color: '#DC143C' }
                ],
                threshold: {
                    line: { color: 'red', width: 4 },
                    thickness: 0.75,
                    value: 90
                }
            },
            number: { font: { size: 16 } },
            title: { font: { size: 14 } }
        };

        const layout = {
            width: 250,
            height: 200,
            margin: { t: 25, r: 25, l: 25, b: 25 },
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#2c3e50' }
        };

        // Create gauges for X, Y, Z, and Resultant
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            const config = { ...gaugeConfig };
            config.value = 0;
            config.title = { text: `${axis === 'R' ? 'Resultant' : axis + '-Axis'} (m/s²)` };
            
            Plotly.newPlot(`gauge${axis}`, [config], layout, { displayModeBar: false });
        });
        
        this.updateGaugeThresholds();
    }

    updateGaugeThresholds() {
        const thresholds = {
            X: {
                green: parseFloat(document.getElementById('xGreen').value),
                yellow: parseFloat(document.getElementById('xYellow').value),
                red: parseFloat(document.getElementById('xRed').value)
            },
            Y: {
                green: parseFloat(document.getElementById('yGreen').value),
                yellow: parseFloat(document.getElementById('yYellow').value),
                red: parseFloat(document.getElementById('yRed').value)
            },
            Z: {
                green: parseFloat(document.getElementById('zGreen').value),
                yellow: parseFloat(document.getElementById('zYellow').value),
                red: parseFloat(document.getElementById('zRed').value)
            },
            R: {
                green: parseFloat(document.getElementById('rGreen').value),
                yellow: parseFloat(document.getElementById('rYellow').value),
                red: parseFloat(document.getElementById('rRed').value)
            }
        };

        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            const t = thresholds[axis];
            const maxRange = Math.max(t.red * 1.2, 30);
            
            const update = {
                'gauge.axis.range': [[-maxRange, maxRange]],
                'gauge.steps': [
                    { range: [-t.green, t.green], color: '#90EE90' },
                    { range: [-t.yellow, -t.green], color: '#FFD700' },
                    { range: [t.green, t.yellow], color: '#FFD700' },
                    { range: [-t.red, -t.yellow], color: '#FF6B6B' },
                    { range: [t.yellow, t.red], color: '#FF6B6B' },
                    { range: [-maxRange, -t.red], color: '#DC143C' },
                    { range: [t.red, maxRange], color: '#DC143C' }
                ]
            };
            
            Plotly.restyle(`gauge${axis}`, update, [0]);
        });
    }

    createFFTCharts() {
        const layout = {
            margin: { t: 20, r: 20, l: 50, b: 50 },
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#2c3e50', size: 11 },
            xaxis: { title: 'Frequency (Hz)', titlefont: { size: 12 } },
            yaxis: { title: 'Magnitude', titlefont: { size: 12 } },
            height: 280
        };

        // Initialize charts with actual data
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            Plotly.newPlot(`fft${axis}`, [], layout, { displayModeBar: false });
        });
        
        // Show complete FFT by default
        this.showCompleteFFT();
    }

    precomputeCompleteFFT() {
        console.log('Precomputing complete FFT data...');
        // Compute FFT for entire datasets
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            const axisKey = axis === 'R' ? 'resultant' : axis.toLowerCase();
            const signal = this.data.map(d => d[axisKey]);
            console.log(`${axis} signal length:`, signal.length, 'Sample values:', signal.slice(0, 5));
            
            const [frequencies, magnitudes] = this.computeFFT(signal);
            console.log(`${axis} FFT - Frequencies:`, frequencies.length, 'Magnitudes:', magnitudes.length);
            
            this.completeFFTData[axis] = {
                frequencies: frequencies,
                magnitudes: magnitudes
            };
        });
        console.log('Complete FFT data:', this.completeFFTData);
    }

    updateFFTDisplay() {
        if (this.fftMode === 'complete') {
            this.showCompleteFFT();
        } else {
            this.showLiveFFT();
        }
    }

    showCompleteFFT() {
        console.log('Showing complete FFT...');
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            if (this.completeFFTData[axis]) {
                console.log(`Plotting complete FFT for ${axis}:`, this.completeFFTData[axis]);
                const trace = {
                    x: this.completeFFTData[axis].frequencies,
                    y: this.completeFFTData[axis].magnitudes,
                    type: 'scatter',
                    mode: 'lines',
                    name: `${axis === 'R' ? 'Resultant' : axis + '-Axis'} (Complete)`,
                    line: { color: this.getAxisColor(axis), width: 2 }
                };
                
                Plotly.react(`fft${axis}`, [trace]);
            } else {
                console.log(`No complete FFT data for ${axis}`);
            }
        });
    }

    showLiveFFT() {
        // Initialize live FFT with empty data
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            const emptyTrace = {
                x: [],
                y: [],
                type: 'scatter',
                mode: 'lines',
                name: `${axis === 'R' ? 'Resultant' : axis + '-Axis'} (Live)`,
                line: { color: this.getAxisColor(axis), width: 2 }
            };
            
            Plotly.react(`fft${axis}`, [emptyTrace]);
        });
        
        // Update with current window FFT
        this.updateLiveFFT();
    }

    updateLiveFFT() {
        if (this.fftMode !== 'live' || !this.data) return;
        
        // Use a sliding window for live FFT (e.g., last 64 samples)
        const windowSize = Math.min(64, this.data.length);
        const startIndex = Math.max(0, this.currentIndex - windowSize + 1);
        const endIndex = Math.min(this.currentIndex + 1, this.data.length);
        
        ['X', 'Y', 'Z', 'R'].forEach(axis => {
            const axisKey = axis === 'R' ? 'resultant' : axis.toLowerCase();
            const windowData = this.data.slice(startIndex, endIndex).map(d => d[axisKey]);
            
            if (windowData.length > 4) { // Minimum samples for meaningful FFT
                const [frequencies, magnitudes] = this.computeFFT(windowData);
                
                const trace = {
                    x: frequencies,
                    y: magnitudes,
                    type: 'scatter',
                    mode: 'lines',
                    name: `${axis === 'R' ? 'Resultant' : axis + '-Axis'} (Live)`,
                    line: { color: this.getAxisColor(axis), width: 2 }
                };
                
                Plotly.react(`fft${axis}`, [trace]);
            }
        });
    }

    createTimelineChart() {
        const traces = [
            {
                x: this.data.map(d => d.time),
                y: this.data.map(d => d.x),
                type: 'scatter',
                mode: 'lines',
                name: 'X-Axis',
                line: { color: '#e74c3c', width: 2 }
            },
            {
                x: this.data.map(d => d.time),
                y: this.data.map(d => d.y),
                type: 'scatter',
                mode: 'lines',
                name: 'Y-Axis',
                line: { color: '#2ecc71', width: 2 }
            },
            {
                x: this.data.map(d => d.time),
                y: this.data.map(d => d.z),
                type: 'scatter',
                mode: 'lines',
                name: 'Z-Axis',
                line: { color: '#3498db', width: 2 }
            },
            {
                x: this.data.map(d => d.time),
                y: this.data.map(d => d.resultant),
                type: 'scatter',
                mode: 'lines',
                name: 'Resultant',
                line: { color: '#9b59b6', width: 3 }
            }
        ];

        const layout = {
            margin: { t: 40, r: 20, l: 60, b: 60 },
            paper_bgcolor: 'rgba(0,0,0,0)',
            plot_bgcolor: 'rgba(0,0,0,0)',
            font: { color: '#2c3e50' },
            xaxis: { title: 'Time (s)' },
            yaxis: { title: 'Acceleration (m/s²)' },
            legend: { x: 0, y: 1 },
            hovermode: 'x unified'
        };

        Plotly.newPlot('timelineChart', traces, layout, { displayModeBar: false });
    }

    computeFFT(signal) {
        const N = signal.length;
        const frequencies = [];
        const magnitudes = [];
        
        // Ensure we have enough samples
        if (N < 4) return [[], []];
        
        // Simple DFT implementation (for demo purposes)
        for (let k = 0; k < Math.floor(N / 2); k++) {
            const freq = k * this.sampleRate / N;
            let real = 0, imag = 0;
            
            for (let n = 0; n < N; n++) {
                const angle = -2 * Math.PI * k * n / N;
                real += signal[n] * Math.cos(angle);
                imag += signal[n] * Math.sin(angle);
            }
            
            const magnitude = Math.sqrt(real * real + imag * imag) * 2 / N;
            if (k > 0) { // Skip DC component for better visualization
                frequencies.push(freq);
                magnitudes.push(magnitude);
            }
        }
        
        return [frequencies, magnitudes];
    }

    updateDials() {
        if (!this.data || this.currentIndex >= this.data.length) return;
        
        const currentData = this.data[this.currentIndex];
        
        // Update gauge values
        Plotly.restyle('gaugeX', { value: [currentData.x.toFixed(2)] }, [0]);
        Plotly.restyle('gaugeY', { value: [currentData.y.toFixed(2)] }, [0]);
        Plotly.restyle('gaugeZ', { value: [currentData.z.toFixed(2)] }, [0]);
        Plotly.restyle('gaugeR', { value: [currentData.resultant.toFixed(2)] }, [0]);
        
        // Update value displays
        document.getElementById('valueX').textContent = currentData.x.toFixed(2);
        document.getElementById('valueY').textContent = currentData.y.toFixed(2);
        document.getElementById('valueZ').textContent = currentData.z.toFixed(2);
        document.getElementById('valueR').textContent = currentData.resultant.toFixed(2);
        
        // Update live FFT if in live mode
        if (this.fftMode === 'live') {
            this.updateLiveFFT();
        }
        
        // Update timeline marker if on timeline tab
        if (document.getElementById('timeline-tab').classList.contains('active')) {
            this.updateTimelineMarker();
        }
    }

    updateTimelineMarker() {
        if (!this.data || this.currentIndex >= this.data.length) return;
        
        const currentTime = this.data[this.currentIndex].time;
        
        // Add or update vertical line at current time
        const shapes = [{
            type: 'line',
            x0: currentTime,
            x1: currentTime,
            y0: 0,
            y1: 1,
            yref: 'paper',
            line: {
                color: 'red',
                width: 2,
                dash: 'dot'
            }
        }];
        
        Plotly.relayout('timelineChart', { shapes: shapes });
    }

    updateTimeDisplay() {
        if (!this.data) return;
        
        const currentTime = this.data[this.currentIndex].time;
        document.getElementById('currentTime').textContent = `${currentTime.toFixed(1)}s`;
        
        const percentage = (this.currentIndex / (this.data.length - 1)) * 100;
        document.getElementById('timeSlider').value = percentage;
    }

    togglePlayback() {
        if (this.isPlaying) {
            this.stopPlayback();
        } else {
            this.startPlayback();
        }
    }

    startPlayback() {
        if (!this.data) return;
        
        this.isPlaying = true;
        document.getElementById('playPauseBtn').innerHTML = '<i class="fas fa-pause"></i>';
        this.updateStatus('Playing...');
        
        const intervalTime = (1000 / this.sampleRate) / this.playbackSpeed;
        
        this.playbackInterval = setInterval(() => {
            if (this.currentIndex >= this.data.length - 1) {
                this.stopPlayback();
                return;
            }
            
            this.currentIndex++;
            this.updateDials();
            this.updateTimeDisplay();
        }, intervalTime);
    }

    stopPlayback() {
        this.isPlaying = false;
        document.getElementById('playPauseBtn').innerHTML = '<i class="fas fa-play"></i>';
        
        if (this.playbackInterval) {
            clearInterval(this.playbackInterval);
            this.playbackInterval = null;
        }
        
        this.updateStatus('Stopped');
    }

    resetPlayback() {
        this.stopPlayback();
        this.currentIndex = 0;
        this.updateDials();
        this.updateTimeDisplay();
        this.updateStatus('Reset to beginning');
    }

    getAxisColor(axis) {
        const colors = {
            'X': '#e74c3c',
            'Y': '#2ecc71',
            'Z': '#3498db',
            'R': '#9b59b6'
        };
        return colors[axis] || '#34495e';
    }

    updateStatus(message) {
        document.querySelector('.status-text').textContent = message;
    }

    showLoading(show) {
        document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
    }
}

// CSV Sample Data Generator
function generateSampleCSV() {
    const samples = 300; // 100 seconds at 3 Hz
    let csv = 'X,Y,Z\n';
    
    for (let i = 0; i < samples; i++) {
        const t = i / 3.0; // time in seconds
        const x = 2 * Math.sin(2 * Math.PI * 0.5 * t) + Math.random() * 0.5;
        const y = 1.5 * Math.cos(2 * Math.PI * 0.3 * t) + Math.random() * 0.3;
        const z = 3 * Math.sin(2 * Math.PI * 0.8 * t) + Math.random() * 0.7;
        
        csv += `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}\n`;
    }
    
    return csv;
}

// Add sample data download button
function addSampleDataButton() {
    const uploadSection = document.querySelector('.upload-section');
    const sampleButton = document.createElement('button');
    sampleButton.className = 'run-button';
    sampleButton.style.marginTop = '1rem';
    sampleButton.style.background = 'linear-gradient(135deg, #27ae60 0%, #2ecc71 100%)';
    sampleButton.innerHTML = '<i class="fas fa-download"></i> Download Sample Data';
    
    sampleButton.addEventListener('click', () => {
        const csvData = generateSampleCSV();
        const blob = new Blob([csvData], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sample_vibration_data.csv';
        a.click();
        window.URL.revokeObjectURL(url);
    });
    
    uploadSection.appendChild(sampleButton);
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    const dashboard = new VibrationDashboard();
    addSampleDataButton();
    
    // Add some helpful tooltips
    const tooltips = {
        'fileInput': 'Upload a CSV file with columns: X, Y, Z (acceleration values)',
        'speedControl': 'Control the playback speed of the vibration data',
        'timeSlider': 'Drag to jump to any time position in the data',
        'xGreen': 'Safe threshold for X-axis vibration',
        'xYellow': 'Warning threshold for X-axis vibration',
        'xRed': 'Critical threshold for X-axis vibration'
    };
    
    Object.entries(tooltips).forEach(([id, tooltip]) => {
        const element = document.getElementById(id);
        if (element) {
            element.title = tooltip;
        }
    });
    
    console.log('Vibration Dashboard initialized successfully!');
});