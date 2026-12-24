import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, doc, setDoc, query, where } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

function safeCreateIcons() {
    if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

safeCreateIcons();

// MEJORA-V2: escapa texto de usuario al pintarlo en el DOM (evita HTML inyectado
// desde notas/nombres). Los datos guardados en Firestore no se modifican.
function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const firebaseConfig = {
    apiKey: "AIzaSyCZO4i0vQbMxdY3DMmfnbnoNOmTBDCiE0U",
    authDomain: "athleticstracker-15125.firebaseapp.com",
    projectId: "athleticstracker-15125",
    storageBucket: "athleticstracker-15125.firebasestorage.app",
    messagingSenderId: "649006902093",
    appId: "1:649006902093:web:ffe33f07d93639af1ae504"
};

const appFB = initializeApp(firebaseConfig);
const auth = getAuth(appFB);
const db = getFirestore(appFB);

// ==========================================
// MOTOR SINTETIZADOR DE SONIDOS (Web Audio API)
// ==========================================
class SoundEffects {
    constructor() { this.ctx = null; }
    init() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    playStep() {
        this.init(); if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(120, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.05);
        gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + 0.05);
    }
    playGun() {
        this.init(); if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(600, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.8, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + 0.2);
    }
    playFoul() {
        this.init(); if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + 0.3);
    }
    playCheer() {
        this.init(); if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(800, this.ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + 0.4);
    }
    playCheck() {
        this.init(); if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(780, this.ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);
        osc.connect(gain); gain.connect(this.ctx.destination);
        osc.start(); osc.stop(this.ctx.currentTime + 0.12);
    }
    playTimerEnd() {
        this.init(); if (!this.ctx) return;
        [0, 0.18, 0.36].forEach((offset, idx) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(idx === 2 ? 980 : 740, this.ctx.currentTime + offset);
            gain.gain.setValueAtTime(0.35, this.ctx.currentTime + offset);
            gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + offset + 0.14);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(this.ctx.currentTime + offset);
            osc.stop(this.ctx.currentTime + offset + 0.14);
        });
    }
}
const sfx = new SoundEffects();

// ==========================================
// MOTOR DEL JUEGO ARCADE ATHLETICS
// ==========================================
class ArcadeEngine {
    constructor(appInstance) {
        this.app = appInstance;
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
        this.mode = 'sprint'; 
        
        this.resetVars();
        this.bindControls();
        if (this.canvas && this.ctx) {
            this.loop();
        }
    }

    resetVars() {
        this.state = 'ready'; 
        this.playerX = 50;
        this.speed = 0;
        this.maxSpeed = 12;
        this.lastStep = null; 
        this.timer = 0;
        this.startTime = 0;
        this.endTime = 0;
        
        this.angle = 45;
        this.angleDir = 1;
        this.foulLineX = 650;
        this.releaseX = 0;
        this.projX = 0;
        this.projY = 0;
        this.projVx = 0;
        this.projVy = 0;
        this.markDistance = 0;
        
        this.jumpY = 0;
        this.jumpVy = 0;
        this.isGrounded = true;

        this.updateInstructions();
    }

    selectGame(mode) {
        this.mode = mode;
        ['sprint', 'javelin', 'longjump'].forEach(m => {
            const btn = document.getElementById(`btn-mode-${m}`);
            if(btn) {
                if(m === mode) btn.className = "px-3 py-1.5 rounded text-xs font-bold bg-amber-500 text-black";
                else btn.className = "px-3 py-1.5 rounded text-xs font-bold text-zinc-400 hover:text-white";
            }
        });
        this.resetGame();
    }

    resetGame() {
        this.resetVars();
    }

    updateInstructions() {
        const inst = document.getElementById('arcade-instructions');
        if(!inst) return;
        if(this.mode === 'sprint') {
            inst.innerHTML = `<span class="bg-amber-500/20 text-amber-400 px-2 py-1 rounded font-bold uppercase">100m Lisos</span> <span>Alterna <strong>◄ / ►</strong> o <strong>A / D</strong> para esprintar lo más rápido posible.</span>`;
        } else if(this.mode === 'javelin') {
            inst.innerHTML = `<span class="bg-amber-500/20 text-amber-400 px-2 py-1 rounded font-bold uppercase">Jabalina</span> <span>1. Corre con <strong>◄ / ►</strong>. 2. Pulsa <strong>ACCIÓN (Espacio)</strong> para fijar ángulo. 3. Pulsa <strong>ACCIÓN</strong> otra vez antes de la línea roja para lanzar.</span>`;
        } else if(this.mode === 'longjump') {
            inst.innerHTML = `<span class="bg-amber-500/20 text-amber-400 px-2 py-1 rounded font-bold uppercase">Salto Longitud</span> <span>1. Corre con <strong>◄ / ►</strong>. 2. Pulsa <strong>ACCIÓN (Espacio)</strong> justo sobre la tabla blanca de plastilina para batir.</span>`;
        }
    }

    bindControls() {
        const handleStep = (dir) => {
            sfx.init();
            if(this.state === 'ready') {
                this.state = 'running';
                this.startTime = performance.now();
                sfx.playGun();
            }
            if(this.state === 'running') {
                if(this.lastStep !== dir) {
                    this.speed = Math.min(this.maxSpeed, this.speed + 1.2);
                    this.lastStep = dir;
                    sfx.playStep();
                }
            }
        };

        const handleAction = () => {
            sfx.init();
            if(this.mode === 'javelin') {
                if(this.state === 'running') {
                    this.state = 'phase2';
                } else if(this.state === 'phase2') {
                    if(this.playerX >= this.foulLineX) {
                        this.state = 'foul';
                        sfx.playFoul();
                    } else {
                        this.state = 'flying';
                        this.releaseX = this.playerX;
                        const rad = (this.angle * Math.PI) / 180;
                        const totalVel = this.speed * 2.2;
                        this.projX = this.playerX;
                        this.projY = 220;
                        this.projVx = Math.cos(rad) * totalVel;
                        this.projVy = -Math.sin(rad) * totalVel;
                        sfx.playCheer();
                    }
                }
            } else if(this.mode === 'longjump') {
                if(this.state === 'running' && this.isGrounded) {
                    if(this.playerX > this.foulLineX + 20) {
                        this.state = 'foul';
                        sfx.playFoul();
                    } else {
                        this.state = 'jumping';
                        this.isGrounded = false;
                        this.jumpVy = -Math.min(14, 6 + this.speed * 0.8);
                        this.releaseX = this.playerX;
                        sfx.playCheer();
                    }
                }
            }
        };

        window.addEventListener('keydown', (e) => {
            if(['ArrowLeft','ArrowRight','ArrowUp','Space','KeyA','KeyD','KeyW'].includes(e.code)) {
                const tabArcade = document.getElementById('tab-arcade');
                if(tabArcade && tabArcade.classList.contains('hidden') === false) {
                    e.preventDefault();
                }
            }
            if(e.code === 'ArrowLeft' || e.code === 'KeyA') handleStep('left');
            if(e.code === 'ArrowRight' || e.code === 'KeyD') handleStep('right');
            if(e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') handleAction();
        });

        document.getElementById('btn-touch-left')?.addEventListener('touchstart', (e)=>{ e.preventDefault(); handleStep('left'); });
        document.getElementById('btn-touch-right')?.addEventListener('touchstart', (e)=>{ e.preventDefault(); handleStep('right'); });
        document.getElementById('btn-touch-action')?.addEventListener('touchstart', (e)=>{ e.preventDefault(); handleAction(); });
        
        document.getElementById('btn-touch-left')?.addEventListener('click', ()=> handleStep('left'));
        document.getElementById('btn-touch-right')?.addEventListener('click', ()=> handleStep('right'));
        document.getElementById('btn-touch-action')?.addEventListener('click', ()=> handleAction());
    }

    update() {
        if(this.state === 'running' || this.state === 'phase2') {
            this.playerX += this.speed;
            this.speed = Math.max(0, this.speed - 0.08);

            if(this.mode === 'sprint' && this.playerX >= 720) {
                this.state = 'finished';
                this.endTime = performance.now();
                const timeSec = ((this.endTime - this.startTime) / 1000).toFixed(2);
                this.markDistance = parseFloat(timeSec);
                sfx.playCheer();
                this.saveArcadeRecord('100m Lisos', this.markDistance);
            }

            if((this.mode === 'javelin' || this.mode === 'longjump') && this.playerX > this.foulLineX && this.state !== 'flying' && this.state !== 'jumping') {
                this.state = 'foul';
                sfx.playFoul();
            }
        }

        if(this.mode === 'javelin' && this.state === 'running') {
            this.angle += 1.8 * this.angleDir;
            if(this.angle >= 80) this.angleDir = -1;
            if(this.angle <= 15) this.angleDir = 1;
        }

        if(this.mode === 'javelin' && this.state === 'flying') {
            this.projX += this.projVx;
            this.projY += this.projVy;
            this.projVy += 0.45; 
            if(this.projY >= 260) {
                this.projY = 260;
                this.state = 'finished';
                const distMeters = ((this.projX - this.releaseX) / 8).toFixed(2);
                this.markDistance = parseFloat(distMeters);
                this.saveArcadeRecord('Lanzamiento de Jabalina', this.markDistance);
            }
        }

        if(this.mode === 'longjump' && this.state === 'jumping') {
            this.playerX += this.speed;
            this.jumpY += this.jumpVy;
            this.jumpVy += 0.5; 
            if(this.jumpY >= 0) {
                this.jumpY = 0;
                this.isGrounded = true;
                this.state = 'finished';
                const distMeters = ((this.playerX - this.releaseX) / 25).toFixed(2);
                this.markDistance = parseFloat(distMeters);
                this.saveArcadeRecord('Salto de Longitud', this.markDistance);
            }
        }
    }

    async saveArcadeRecord(prueba, marca) {
        if(!this.app.currentUser) return;
        if(!this.app.data.arcadeRecords) this.app.data.arcadeRecords = {};
        
        const prev = this.app.data.arcadeRecords[prueba];
        let isBetter = false;
        if(prueba === '100m Lisos') isBetter = !prev || marca < prev;
        else isBetter = !prev || marca > prev;

        if(isBetter) {
            this.app.data.arcadeRecords[prueba] = marca;
            await this.app.saveToCloud();
            this.app.showToast(`¡NUEVO RÉCORD ARCADE! ${marca} ${prueba==='100m Lisos'?'s':'m'}`);
        }
    }

    draw() {
        if (!this.ctx || !this.canvas) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.ctx.fillStyle = '#0f172a'; this.ctx.fillRect(0, 0, 800, 180);
        this.ctx.fillStyle = '#1e293b'; this.ctx.fillRect(0, 140, 800, 40);
        this.ctx.fillStyle = '#b91c1c'; this.ctx.fillRect(0, 180, 800, 140);

        this.ctx.strokeStyle = '#ffffff'; this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(0, 220); this.ctx.lineTo(800, 220);
        this.ctx.moveTo(0, 260); this.ctx.lineTo(800, 260);
        this.ctx.stroke();

        if(this.mode === 'sprint') {
            this.ctx.fillStyle = '#ffffff'; this.ctx.fillRect(720, 180, 10, 80);
            this.ctx.fillStyle = '#f59e0b'; this.ctx.font = 'bold 12px Inter';
            this.ctx.fillText('META 100M', 710, 175);
        } else if(this.mode === 'javelin') {
            this.ctx.fillStyle = '#ef4444'; this.ctx.fillRect(this.foulLineX, 180, 6, 80);
            this.ctx.font = 'bold 10px Inter'; this.ctx.fillText('NULO', this.foulLineX - 10, 175);
        } else if(this.mode === 'longjump') {
            this.ctx.fillStyle = '#ffffff'; this.ctx.fillRect(this.foulLineX, 220, 15, 30);
            this.ctx.fillStyle = '#ef4444'; this.ctx.fillRect(this.foulLineX + 12, 220, 3, 30);
            this.ctx.fillStyle = '#d97706'; this.ctx.fillRect(this.foulLineX + 15, 215, 140, 40);
        }

        const drawY = 220 + this.jumpY;
        this.ctx.fillStyle = '#f59e0b';
        this.ctx.beginPath(); this.ctx.arc(this.playerX, drawY - 30, 8, 0, Math.PI * 2); this.ctx.fill();

        this.ctx.strokeStyle = '#f59e0b'; this.ctx.lineWidth = 4;
        this.ctx.beginPath(); this.ctx.moveTo(this.playerX, drawY - 22); this.ctx.lineTo(this.playerX, drawY - 8); 
        
        const legOffset = Math.sin(this.playerX * 0.2) * 12;
        this.ctx.moveTo(this.playerX, drawY - 8); this.ctx.lineTo(this.playerX - legOffset, drawY + 8);
        this.ctx.moveTo(this.playerX, drawY - 8); this.ctx.lineTo(this.playerX + legOffset, drawY + 8);
        this.ctx.stroke();

        if(this.mode === 'javelin') {
            if(this.state === 'running' || this.state === 'phase2') {
                const rad = (this.angle * Math.PI) / 180;
                this.ctx.strokeStyle = '#e2e8f0'; this.ctx.lineWidth = 3;
                this.ctx.beginPath(); this.ctx.moveTo(this.playerX - 10, drawY - 15);
                this.ctx.lineTo(this.playerX + Math.cos(rad) * 35, (drawY - 15) - Math.sin(rad) * 35); this.ctx.stroke();
                this.ctx.fillStyle = '#ffffff'; this.ctx.font = 'bold 12px Inter';
                this.ctx.fillText(`Ángulo: ${Math.round(this.angle)}°`, this.playerX - 20, drawY - 45);
            } else if(this.state === 'flying' || (this.state === 'finished' && this.mode === 'javelin')) {
                this.ctx.strokeStyle = '#e2e8f0'; this.ctx.lineWidth = 3;
                this.ctx.beginPath(); this.ctx.moveTo(this.projX, this.projY);
                this.ctx.lineTo(this.projX + 25, this.projY - 10); this.ctx.stroke();
            }
        }

        if(this.state === 'ready') {
            this.ctx.fillStyle = '#ffffff'; this.ctx.font = 'bold 18px Inter'; this.ctx.textAlign = 'center';
            this.ctx.fillText('¡LISTOS! PULSA ◄ / ► O CONTROLES PARA INICIAR', 400, 100);
        } else if(this.state === 'foul') {
            this.ctx.fillStyle = '#ef4444'; this.ctx.font = 'black 26px Inter'; this.ctx.textAlign = 'center';
            this.ctx.fillText('¡INTENTO NULO! (LÍNEA TRASPASADA)', 400, 100);
        } else if(this.state === 'finished') {
            this.ctx.fillStyle = '#10b981'; this.ctx.font = 'black 28px Inter'; this.ctx.textAlign = 'center';
            if(this.mode === 'sprint') this.ctx.fillText(`¡TIEMPO FINAL: ${this.markDistance} s!`, 400, 90);
            else this.ctx.fillText(`¡MARCA FINAL: ${this.markDistance} m!`, 400, 90);
        }
        this.ctx.textAlign = 'left';
    }

    loop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.loop());
    }
}

// ==========================================
// SISTEMA DE RANGOS (HIERRO -> OLÍMPICO CROMÁTICO)
// ==========================================
const RANK_TIERS = [
    { name: 'Hierro I', tier: 'Hierro', color: '#71717a', bg: 'rgba(113,113,122,0.15)', border: 'rgba(113,113,122,0.4)' },
    { name: 'Hierro II', tier: 'Hierro', color: '#71717a', bg: 'rgba(113,113,122,0.18)', border: 'rgba(113,113,122,0.45)' },
    { name: 'Hierro III', tier: 'Hierro', color: '#a1a1aa', bg: 'rgba(161,161,170,0.2)', border: 'rgba(161,161,170,0.5)' },
    { name: 'Bronce I', tier: 'Bronce', color: '#cd7f32', bg: 'rgba(205,127,50,0.15)', border: 'rgba(205,127,50,0.4)' },
    { name: 'Bronce II', tier: 'Bronce', color: '#cd7f32', bg: 'rgba(205,127,50,0.2)', border: 'rgba(205,127,50,0.45)' },
    { name: 'Bronce III', tier: 'Bronce', color: '#e09145', bg: 'rgba(224,145,69,0.22)', border: 'rgba(224,145,69,0.5)' },
    { name: 'Plata I', tier: 'Plata', color: '#cbd5e1', bg: 'rgba(203,213,225,0.15)', border: 'rgba(203,213,225,0.4)' },
    { name: 'Plata II', tier: 'Plata', color: '#cbd5e1', bg: 'rgba(203,213,225,0.2)', border: 'rgba(203,213,225,0.45)' },
    { name: 'Plata III', tier: 'Plata', color: '#f1f5f9', bg: 'rgba(241,245,249,0.22)', border: 'rgba(241,245,249,0.5)' },
    { name: 'Oro I', tier: 'Oro', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.4)' },
    { name: 'Oro II', tier: 'Oro', color: '#f59e0b', bg: 'rgba(245,158,11,0.2)', border: 'rgba(245,158,11,0.5)' },
    { name: 'Oro III', tier: 'Oro', color: '#fbbf24', bg: 'rgba(251,191,36,0.25)', border: 'rgba(251,191,36,0.55)' },
    { name: 'Rubí I', tier: 'Rubí', color: '#ef4444', bg: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0.4)' },
    { name: 'Rubí II', tier: 'Rubí', color: '#ef4444', bg: 'rgba(239,68,68,0.2)', border: 'rgba(239,68,68,0.5)' },
    { name: 'Rubí III', tier: 'Rubí', color: '#f87171', bg: 'rgba(248,113,113,0.25)', border: 'rgba(248,113,113,0.55)' },
    { name: 'Esmeralda I', tier: 'Esmeralda', color: '#10b981', bg: 'rgba(16,185,129,0.15)', border: 'rgba(16,185,129,0.4)' },
    { name: 'Esmeralda II', tier: 'Esmeralda', color: '#10b981', bg: 'rgba(16,185,129,0.2)', border: 'rgba(16,185,129,0.5)' },
    { name: 'Esmeralda III', tier: 'Esmeralda', color: '#34d399', bg: 'rgba(52,211,153,0.25)', border: 'rgba(52,211,153,0.55)' },
    { name: 'Diamante I', tier: 'Diamante', color: '#06b6d4', bg: 'rgba(6,182,212,0.15)', border: 'rgba(6,182,212,0.4)' },
    { name: 'Diamante II', tier: 'Diamante', color: '#06b6d4', bg: 'rgba(6,182,212,0.22)', border: 'rgba(6,182,212,0.5)' },
    { name: 'Diamante III', tier: 'Diamante', color: '#22d3ee', bg: 'rgba(34,211,238,0.26)', border: 'rgba(34,211,238,0.6)' },
    { name: 'Campeón I', tier: 'Campeón', color: '#a855f7', bg: 'rgba(168,85,247,0.16)', border: 'rgba(168,85,247,0.45)' },
    { name: 'Campeón II', tier: 'Campeón', color: '#a855f7', bg: 'rgba(168,85,247,0.22)', border: 'rgba(168,85,247,0.55)' },
    { name: 'Campeón III', tier: 'Campeón', color: '#c084fc', bg: 'rgba(192,132,252,0.28)', border: 'rgba(192,132,252,0.65)' },
    {
        name: 'OLÍMPICO',
        tier: 'Olímpico',
        color: '#7a5c00',
        bg: 'rgba(198,242,78,0.35)',
        border: '#7a5c00',
        isOlympic: true
    }
];

// ==========================================
// RONDA 2: gimnasio estilo Symmetry, ejercicios de tiempo,
// temporizador por hora de fin y borrador local.
// Todo lo nuevo en Firestore es OPCIONAL; los borradores y los
// temporizadores viven SOLO en localStorage, nunca en la nube.
// ==========================================
const GYM_DRAFT_KEY = 'athleticsPro_gymDraft_v1';
const REST_TIMER_KEY = 'athleticsPro_restTimer_v1';
// RONDA 4.6: marca de version visible (se pinta en Copia de seguridad).
// Cambiar en cada ronda junto con la version de cache de sw.js.
const APP_VERSION = 'v4.33 · 24 dic 2026';
// RONDA 4.6: notificacion de descanso. Tag unico para reemplazar la
// anterior; la notificacion se actualiza cada segundo reutilizando el mismo tag
// y en silencio; Android puede agrupar o retrasar el repintado en
// segundo plano, asi que la cuenta exacta vive en la barra de la app.
const REST_NOTIF_TAG = 'athletics-pro-rest';
const REST_NOTIF_ASKED_KEY = 'athleticsPro_restNotifAsked_v1';
const REST_NOTIF_UPDATE_STEP_S = 1;
function restNotifBucket(remainingSec) {
    return Math.ceil(Math.max(0, remainingSec || 0) / REST_NOTIF_UPDATE_STEP_S);
}
// ¿Toca actualizar la notificacion? Solo cuando cambia el segundo
// (o se fuerza, p. ej. al pausar, ajustar o terminar el descanso).
function shouldUpdateRestNotif(lastBucket, remainingSec, force) {
    return !!force || restNotifBucket(remainingSec) !== lastBucket;
}
const EXERCISE_GROUPS_KEY = 'athleticsPro_exerciseGroups_v1';

// Grupos por parte del cuerpo (solo UI; el sistema de rangos usa
// EXERCISE_RANK_PROFILES por ejercicio, con la escala por familia de
// getExerciseProfile() como fallback para ejercicios personalizados).
const EXERCISE_GROUPS = {
    'Piernas': ['Sentadilla Profunda', 'Sentadilla Frontal', 'Sentadilla Goblet', 'Sentadilla Búlgara', 'Peso Muerto', 'Peso Muerto Rumano', 'Hip Thrust', 'Prensa de Piernas', 'Zancadas', 'Curl Femoral', 'Extensión de Cuádriceps', 'Elevación de Gemelos', 'Abductores en Máquina', 'Aductores en Máquina'],
    'Pecho': ['Press Banca', 'Press Banca Inclinado', 'Press con Mancuernas', 'Aperturas con Mancuernas', 'Fondos en Paralelas'],
    'Espalda': ['Remo con Barra', 'Remo con Mancuerna', 'Dominadas', 'Jalón al Pecho', 'Remo en Polea', 'Tirón Corto de Lanzador'],
    'Hombros': ['Press Militar', 'Elevaciones Laterales', 'Face Pull'],
    'Brazos': ['Curl de Bíceps', 'Curl Martillo', 'Extensión de Tríceps', 'Press Francés'],
    'Core': ['Plancha', 'Plancha Lateral', 'Hollow Hold', 'Crunch Abdominal', 'Rueda Abdominal'],
    'Full Body / Otros': ['Power Clean', 'Arranque', 'Kettlebell Swing', 'Thrusters', 'Burpees']
};
// Nota corta visible en el selector y en Rangos para ejercicios cuyo
// nombre solo no basta para distinguir el gesto exacto.
const EXERCISE_NOTES = {
    'Tirón Corto de Lanzador': 'Tumbado boca arriba con toda la espalda sobre un banco alto; brazo lanzador por arriba, mano agarrando la goma con la pesa colgando de ella; mini tirones hacia arriba de pocos centímetros, con el brazo siempre ahí arriba sin rotar; al bajar, deja que estire para ganar elasticidad.'
};
const GROUP_ORDER = Object.keys(EXERCISE_GROUPS);
const EXERCISE_GROUP_MAP = {};
Object.entries(EXERCISE_GROUPS).forEach(([g, list]) => list.forEach(e => { EXERCISE_GROUP_MAP[e] = g; }));
// Catálogo base: los 7 originales + habituales de atletismo/fuerza.
const BASE_EXERCISES = GROUP_ORDER.flatMap(g => EXERCISE_GROUPS[g]);

// ==========================================
// RONDA 4.13/4.14: tecnica animada por PATRONES de movimiento.
// RONDA 4.32 (local, sin subir): 7 videos aprobados el 23 dic
// (tiron corto, aperturas, hollow hold, rueda abdominal,
// kettlebell swing, burpees y arranque). Quedan remo con
// mancuerna y thrusters sin video.
// Figura anatomica 3D oscura estilo Symmetry (musculatura realista,
// pantalon blanco, discos claros, zonas trabajadas en voltio) en
// video generado directamente, fluido y en bucle sin corte, desde
// el punto de vista que mejor ensena la tecnica de cada ejercicio.
// Cada patron lleva su asset technique-*.js y se carga solo al
// abrir el panel. Hechos: sentadilla, press banca, remo con barra,
// dominadas, press militar, peso muerto, bulgara, elevaciones
// laterales, extension de triceps, hip thrust, prensa de
// piernas, plancha, jalon al pecho, curl de biceps, fondos
// en paralelas, face pull, curl martillo, extension de
// cuadriceps y peso muerto rumano (hip thrust rehecho en la
// tanda 5: espalda encima del borde del banco, gluteo en
// voltio e isquios en verde menor). Tanda nocturna v4.14:
// press frances, curl femoral y zancadas nuevos, y press
// militar rehecho frontal (barra nivelada, baja a claviculas)
// sustituyendo al anterior. Remo sigue senalado: el reintento
// redujo el balanceo del torso a la mitad pero no lo elimino.
// Gemelos descartado: la cabeza se salia del encuadre arriba.
// Tanda nocturna v4.15: press con mancuernas, remo en polea y
// plancha lateral nuevos. Descartados: aperturas (se convertia
// en press alterno), remo con mancuerna (verde invertido:
// deltoides en voltio y dorsal en verde menor) y gemelos (el
// talon nunca baja bajo el borde, sin fase de estiramiento).
// Tanda v4.16: crunch abdominal nuevo. Descartados: aperturas
// (al cerrar flexiona el codo y se convierte en press), remo
// con mancuerna (rota el torso y el dorsal desaparece arriba)
// y remo con barra (balanceo 16%, peor que el actual). Hollow
// hold y gemelos sin video: limite diario de generacion (429);
// pose de gemelos lista en atletismo-pruebas/gemelos5/.
// ==========================================
const TECHNIQUE_PATTERNS = {
    sentadilla: {
        title: 'Sentadilla',
        asset: './technique-squat.js', videoVar: 'TECHNIQUE_SQUAT_VIDEO', posterVar: 'TECHNIQUE_SQUAT_POSTER', ratio: '400 / 444',
        durationMs: 4300,
        cues: [
            'Cadera atrás y abajo flexionando cadera y rodillas a la vez, hasta que los muslos queden paralelos al suelo o un poco más abajo.',
            'Rodillas en la dirección de los pies, talones pegados al suelo.',
            'Espalda neutra y pecho arriba; sube empujando el suelo.'
        ],
    },
    banca: {
        title: 'Press banca',
        asset: './technique-bench.js', videoVar: 'TECHNIQUE_BENCH_VIDEO', posterVar: 'TECHNIQUE_BENCH_POSTER', ratio: '480 / 304',
        durationMs: 3250,
        cues: [
            'Omóplatos juntos y pegados al banco, pies firmes en el suelo.',
            'Baja la barra controlada hasta tocar el pecho, codos a unos 45°.',
            'Empuja la barra hacia arriba y ligeramente hacia atrás, sin despegar el culo del banco.'
        ],
    },
    remo: {
        title: 'Remo con barra',
        asset: './technique-remo.js', videoVar: 'TECHNIQUE_ROW_VIDEO', posterVar: 'TECHNIQUE_ROW_POSTER', ratio: '448 / 754', width: '260px',
        durationMs: 3000,
        cues: [
            'Cadera atrás y torso inclinado con la espalda plana, rodillas semiflexionadas.',
            'Tira la barra hacia el abdomen bajo llevando los codos hacia atrás, pegados al cuerpo.',
            'Baja controlada hasta estirar los brazos sin redondear la espalda ni balancearte.'
        ],
    },
    dominadas: {
        title: 'Dominadas',
        asset: './technique-dominadas.js', videoVar: 'TECHNIQUE_PULLUP_VIDEO', posterVar: 'TECHNIQUE_PULLUP_POSTER', ratio: '400 / 800', width: '240px',
        durationMs: 4430,
        cues: [
            'Agarre algo más ancho que los hombros y cuelga con los brazos extendidos.',
            'Sube apretando la espalda hasta pasar la barbilla por encima de la barra, sin balancearte ni dar patadas.',
            'Baja controlado hasta extender los brazos del todo en cada repetición.'
        ],
    },
    militar: {
        title: 'Press militar',
        asset: './technique-press-militar.js', videoVar: 'TECHNIQUE_OHP_VIDEO', posterVar: 'TECHNIQUE_OHP_POSTER', ratio: '448 / 896', width: '240px',
        durationMs: 4460,
        cues: [
            'Barra a la altura de las clavículas, antebrazos verticales y glúteo y abdomen apretados.',
            'Empuja la barra en línea recta sobre la cabeza sin arquear la espalda ni ayudarte con las piernas.',
            'Bloquea arriba con los brazos extendidos y baja controlada hasta las clavículas.'
        ],
    },
    pesoMuerto: {
        title: 'Peso muerto',
        asset: './technique-peso-muerto.js', videoVar: 'TECHNIQUE_DEADLIFT_VIDEO', posterVar: 'TECHNIQUE_DEADLIFT_POSTER', ratio: '448 / 784', width: '250px',
        durationMs: 2625,
        cues: [
            'Barra pegada a las tibias, cadera atrás y espalda neutra, pecho arriba.',
            'Empuja el suelo con las piernas y mantén la barra rozando muslos al subir.',
            'Bloquea de pie apretando el glúteo, sin echar la espalda hacia atrás; baja llevando la cadera atrás.'
        ],
    },
    bulgara: {
        title: 'Sentadilla búlgara',
        asset: './technique-bulgara.js', videoVar: 'TECHNIQUE_BULGARIAN_VIDEO', posterVar: 'TECHNIQUE_BULGARIAN_POSTER', ratio: '440 / 582', width: '280px',
        durationMs: 4330,
        cues: [
            'Pie trasero apoyado en el banco y pie delantero firme, talón siempre en el suelo.',
            'Baja en vertical con la rodilla delantera siguiendo la dirección del pie, torso ligeramente inclinado.',
            'Sube empujando con todo el pie delantero; la pierna de atrás solo ayuda a equilibrarte.'
        ],
    },
    laterales: {
        title: 'Elevaciones laterales',
        asset: './technique-elevaciones-laterales.js', videoVar: 'TECHNIQUE_LATERAL_VIDEO', posterVar: 'TECHNIQUE_LATERAL_POSTER', ratio: '440 / 510',
        durationMs: 3330,
        cues: [
            'Mancuernas a los lados, codos ligeramente flexionados y torso quieto.',
            'Sube los brazos por los lados, ligeramente por delante del cuerpo, guiando con los codos hasta la altura de los hombros y sin encogerlos hacia las orejas.',
            'Baja controlado hasta casi tocar los muslos, sin balancearte ni ayudarte con impulso.'
        ],
    },
    triceps: {
        title: 'Extensión de tríceps',
        asset: './technique-extension-triceps.js', videoVar: 'TECHNIQUE_TRICEPS_VIDEO', posterVar: 'TECHNIQUE_TRICEPS_POSTER', ratio: '448 / 896', width: '240px',
        durationMs: 3170,
        cues: [
            'Codos pegados al cuerpo y quietos durante todo el recorrido.',
            'Extiende los antebrazos hacia abajo hasta bloquear, apretando el tríceps sin mover los hombros.',
            'Deja subir controlado hasta que los antebrazos pasen un poco de la horizontal, sin separar los codos.'
        ],
    },
    hipThrust: {
        title: 'Hip thrust',
        asset: './technique-hip-thrust.js', videoVar: 'TECHNIQUE_HIPTHRUST_VIDEO', posterVar: 'TECHNIQUE_HIPTHRUST_POSTER', ratio: '480 / 270',
        durationMs: 3700,
        cues: [
            'Espalda alta encima del borde del banco, justo bajo los omóplatos, pivotando ahí sin resbalar; barra en el pliegue de la cadera.',
            'Barbilla recogida mirando hacia las rodillas y costillas abajo, sin arquear la zona lumbar; tibias verticales arriba.',
            'Sube hasta la línea hombros-cadera-rodillas apretando el glúteo: trabaja el glúteo y también los isquiotibiales. Baja controlado.'
        ],
    },
    prensa: {
        title: 'Prensa de piernas',
        asset: './technique-prensa-piernas.js', videoVar: 'TECHNIQUE_LEGPRESS_VIDEO', posterVar: 'TECHNIQUE_LEGPRESS_POSTER', ratio: '480 / 320',
        durationMs: 2375,
        cues: [
            'Espalda y culo pegados al respaldo, pies en el centro de la plataforma a la anchura de los hombros.',
            'Baja flexionando las rodillas en la dirección de los pies, solo hasta donde la espalda baja no se despegue ni se redondee.',
            'Empuja con todo el pie sin bloquear las rodillas de golpe arriba.'
        ],
    },
    plancha: {
        title: 'Plancha',
        asset: './technique-plancha.js', videoVar: 'TECHNIQUE_PLANK_VIDEO', posterVar: 'TECHNIQUE_PLANK_POSTER', ratio: '480 / 320',
        durationMs: 5500,
        cues: [
            'Antebrazos en el suelo con los codos justo debajo de los hombros.',
            'Cuerpo en línea recta de la cabeza a los talones: cadera ni caída ni levantada, mirada al suelo.',
            'Aprieta abdomen y glúteo como si te fueran a dar un golpe en la tripa y respira sin aguantar el aire.'
        ],
    },
    jalon: {
        title: 'Jalón al pecho',
        asset: './technique-jalon-pecho.js', videoVar: 'TECHNIQUE_PULLDOWN_VIDEO', posterVar: 'TECHNIQUE_PULLDOWN_POSTER', ratio: '448 / 896', width: '240px',
        durationMs: 4000,
        cues: [
            'Muslos sujetos bajo el rodillo y agarre prono algo más ancho que los hombros.',
            'Pecho arriba con una ligera inclinación fija: lleva los codos abajo y atrás y la barra a la parte alta del pecho, por delante de la cara.',
            'Deja subir la barra controlado hasta extender los brazos, sin balancear el torso.'
        ],
    },
    curl: {
        title: 'Curl de bíceps',
        asset: './technique-curl-biceps.js', videoVar: 'TECHNIQUE_CURL_VIDEO', posterVar: 'TECHNIQUE_CURL_POSTER', ratio: '440 / 930', width: '240px',
        durationMs: 2790,
        cues: [
            'De pie, mancuerna en la mano con la palma hacia arriba y el codo pegado al costado.',
            'Sube flexionando solo el codo, sin balancear el torso ni adelantar el hombro.',
            'Baja controlado hasta extender casi del todo, manteniendo el codo quieto en su sitio.'
        ],
    },
    fondos: {
        title: 'Fondos en paralelas',
        asset: './technique-fondos.js', videoVar: 'TECHNIQUE_DIPS_VIDEO', posterVar: 'TECHNIQUE_DIPS_POSTER', ratio: '440 / 780', width: '260px',
        durationMs: 4380,
        cues: [
            'Inclínate un poco hacia delante y baja controlado, con los codos hacia atrás y pegados al cuerpo.',
            'Baja solo hasta que el brazo quede paralelo al suelo; si pincha el hombro, para antes.',
            'Empuja las paralelas hacia el suelo hasta bloquear, con los hombros lejos de las orejas y sin balancear las piernas.'
        ],
    },
    facePull: {
        title: 'Face pull',
        asset: './technique-face-pull.js', videoVar: 'TECHNIQUE_FACEPULL_VIDEO', posterVar: 'TECHNIQUE_FACEPULL_POSTER', ratio: '240 / 480', width: '240px',
        durationMs: 2790,
        cues: [
            'Polea a la altura de la cara o un poco por encima, cuerda con agarre neutro y pulgares hacia ti; paso atrás con el torso firme.',
            'Tira hacia la cara liderando con los codos altos y hacia atrás, separando las manos hasta junto a las orejas y juntando las escápulas sin encoger los hombros.',
            'Vuelve controlado hasta extender los brazos del todo; si el torso se balancea, baja el peso.'
        ],
    },
    martillo: {
        title: 'Curl martillo',
        asset: './technique-curl-martillo.js', videoVar: 'TECHNIQUE_HAMMER_VIDEO', posterVar: 'TECHNIQUE_HAMMER_POSTER', ratio: '442 / 1040', width: '240px',
        durationMs: 3620,
        cues: [
            'Agarre neutro con la palma mirando al muslo y la muñeca recta durante todo el recorrido, sin supinar.',
            'Codo pegado al costado y quieto: sube flexionando solo el codo, sin balancear el torso ni adelantar el hombro.',
            'Baja controlado hasta extender casi del todo, manteniendo el agarre neutro.'
        ],
    },
    extensionCuadriceps: {
        title: 'Extensión de cuádriceps',
        asset: './technique-extension-cuadriceps.js', videoVar: 'TECHNIQUE_LEGEXT_VIDEO', posterVar: 'TECHNIQUE_LEGEXT_POSTER', ratio: '480 / 320',
        durationMs: 2375,
        cues: [
            'Espalda apoyada y rodillas alineadas con el eje de la máquina; rodillo sobre la tibia, justo encima del tobillo.',
            'Agárrate a los laterales con el culo pegado al asiento y extiende hasta casi bloquear, apretando el cuádriceps arriba.',
            'Baja controlado sin dejar caer el peso ni rebotar abajo.'
        ],
    },
    rumano: {
        title: 'Peso muerto rumano',
        asset: './technique-peso-muerto-rumano.js', videoVar: 'TECHNIQUE_RDL_VIDEO', posterVar: 'TECHNIQUE_RDL_POSTER', ratio: '480 / 960', width: '250px',
        durationMs: 3830,
        cues: [
            'Es una bisagra, no una sentadilla: rodillas semiflexionadas con el ángulo casi fijo y la cadera yendo atrás.',
            'Desliza la barra pegada a muslos y tibias, espalda neutra, bajando solo hasta donde la cadera deja de ir atrás, sin buscar el suelo.',
            'Sube empujando la cadera adelante y apretando el glúteo hasta quedar de pie, sin echar la espalda atrás.'
        ],
    },
    pressFrances: {
        title: 'Press francés',
        asset: './technique-press-frances.js', videoVar: 'TECHNIQUE_FRENCHPRESS_VIDEO', posterVar: 'TECHNIQUE_FRENCHPRESS_POSTER', ratio: '480 / 372',
        durationMs: 2625,
        cues: [
            'Tumbado en el banco, brazos verticales y codos fijos apuntando al techo: solo se mueve el antebrazo. Si los codos caen hacia el torso, se convierte en press cerrado.',
            'Baja la barra controlada en arco corto hasta la frente o justo detrás de la cabeza, sin rebotar.',
            'Extiende los codos sin abrirlos ni bloquear de golpe, con los pies firmes y la espalda apoyada sin arquear en exceso.'
        ],
    },
    curlFemoral: {
        title: 'Curl femoral',
        asset: './technique-curl-femoral.js', videoVar: 'TECHNIQUE_LEGCURL_VIDEO', posterVar: 'TECHNIQUE_LEGCURL_POSTER', ratio: '480 / 272',
        durationMs: 4420,
        cues: [
            'Cadera y muslos pegados al banco durante todo el ciclo: si la cadera se despega, parte del trabajo se lo lleva la zona lumbar.',
            'Rodillas alineadas con el eje de la máquina y rodillo sobre el tendón de Aquiles, justo encima del talón, no sobre el gemelo.',
            'Lleva los talones hacia el glúteo con una pausa breve y baja controlado en 2-3 segundos hasta casi extender, sin dejar caer el peso.'
        ],
    },
    zancadas: {
        title: 'Zancadas',
        asset: './technique-zancadas.js', videoVar: 'TECHNIQUE_LUNGE_VIDEO', posterVar: 'TECHNIQUE_LUNGE_POSTER', ratio: '460 / 588', width: '280px',
        durationMs: 4460,
        cues: [
            'Paso largo y baja la cadera en vertical hasta que ambas rodillas queden a unos 90°, con la rodilla trasera a pocos centímetros del suelo sin apoyarla.',
            'Rodilla delantera en línea con el pie, sobre el tobillo y sin meterse hacia dentro; talón delantero pegado y talón trasero elevado.',
            'Torso erguido y abdomen firme: sube empujando con todo el pie delantero y apretando el glúteo, sin balancearte ni ayudarte con la pierna trasera.'
        ],
    },
    pressMancuernas: {
        title: 'Press con mancuernas',
        asset: './technique-press-mancuernas.js', videoVar: 'TECHNIQUE_DBPRESS_VIDEO', posterVar: 'TECHNIQUE_DBPRESS_POSTER', ratio: '480 / 270',
        durationMs: 3330,
        cues: [
            'Omóplatos juntos y pegados al banco, pies firmes en el suelo y culo sin despegar.',
            'Baja las mancuernas controladas a los lados del pecho, con los codos a unos 45° del torso y los antebrazos verticales.',
            'Empuja hacia arriba y ligeramente hacia dentro sin chocar las mancuernas arriba.'
        ],
    },
    remoPolea: {
        title: 'Remo en polea',
        asset: './technique-remo-polea.js', videoVar: 'TECHNIQUE_CABLEROW_VIDEO', posterVar: 'TECHNIQUE_CABLEROW_POSTER', ratio: '480 / 374',
        durationMs: 2420,
        cues: [
            'Sentado con los pies apoyados y las rodillas semiflexionadas: torso erguido y fijo, sin balancearte adelante y atrás.',
            'Tira el agarre hacia el abdomen llevando los codos hacia atrás pegados al cuerpo y juntando las escápulas, sin encoger los hombros.',
            'Vuelve controlado hasta extender los brazos dejando que las escápulas se separen, sin redondear la espalda baja.'
        ],
    },
    planchaLateral: {
        title: 'Plancha lateral',
        asset: './technique-plancha-lateral.js', videoVar: 'TECHNIQUE_SIDEPLANK_VIDEO', posterVar: 'TECHNIQUE_SIDEPLANK_POSTER', ratio: '480 / 272',
        durationMs: 4000,
        cues: [
            'Antebrazo en el suelo con el codo justo debajo del hombro y la mano libre en la cadera.',
            'Cuerpo en línea recta de la cabeza a los talones, con la cadera alta: ni caída ni rotada hacia delante o atrás.',
            'Aprieta los oblicuos y el glúteo y respira sin aguantar el aire; si la cadera cae, apoya la rodilla de abajo.'
        ],
    },
    crunch: {
        title: 'Crunch abdominal',
        asset: './technique-crunch.js', videoVar: 'TECHNIQUE_CRUNCH_VIDEO', posterVar: 'TECHNIQUE_CRUNCH_POSTER', ratio: '480 / 266',
        durationMs: 2460,
        cues: [
            'Boca arriba con las rodillas flexionadas y los pies apoyados: lleva las costillas hacia la pelvis despegando solo cabeza y omóplatos, con la zona lumbar pegada al suelo y sin sentarte del todo.',
            'Brazos cruzados al pecho o manos junto a las sienes sin entrelazarlas: no tires del cuello, barbilla ligeramente recogida.',
            'Pausa breve arriba apretando el abdomen, exhala al subir e inhala al bajar controlado sin dejar caer la espalda de golpe.'
        ],
    },
    abductores: {
        title: 'Abductores en máquina',
        asset: './technique-abductores.js', videoVar: 'TECHNIQUE_ABDUCTOR_VIDEO', posterVar: 'TECHNIQUE_ABDUCTOR_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 5210,
        cues: [
            'Espalda apoyada en el respaldo, pies firmes en los reposapiés y almohadillas pegadas a la cara externa de las rodillas; agárrate a los laterales.',
            'Abre las piernas desde la cadera empujando las almohadillas hacia fuera, con el torso quieto y sin balancearte ni ayudarte con las manos.',
            'Pausa breve en la apertura máxima apretando el lateral del glúteo y vuelve controlado, sin dejar que las placas caigan de golpe ni juntar las rodillas del todo entre repeticiones.'
        ],
    },
    aductores: {
        title: 'Aductores en máquina',
        asset: './technique-aductores.js', videoVar: 'TECHNIQUE_ADDUCTOR_VIDEO', posterVar: 'TECHNIQUE_ADDUCTOR_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 5000,
        cues: [
            'Espalda apoyada en el respaldo, pies firmes en los reposapiés y almohadillas pegadas a la cara interna de las rodillas; agárrate a los laterales.',
            'Junta las piernas desde la cadera empujando las almohadillas hacia el centro, con el torso quieto y sin balancearte ni ayudarte con las manos.',
            'Pausa breve con las rodillas casi tocándose apretando la cara interna del muslo y vuelve controlado, sin dejar que las placas caigan de golpe.'
        ],
    },
    powerClean: {
        title: 'Power Clean',
        asset: './technique-powerclean.js', videoVar: 'TECHNIQUE_POWERCLEAN_VIDEO', posterVar: 'TECHNIQUE_POWERCLEAN_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 4000,
        cues: [
            'Barra sobre el mediopié, agarre algo más ancho que los hombros, espalda neutra y pecho arriba; empuja el suelo con las piernas manteniendo la barra pegada a las espinillas y los brazos rectos.',
            'Al pasar las rodillas extiende cadera, rodillas y tobillos de golpe, como un salto, encogiendo los hombros; la barra sube pegada al cuerpo, sin tirar de brazos.',
            'Métete bajo la barra y recíbela sobre los hombros en media sentadilla, codos altos y apuntando al frente; ponte de pie del todo y baja la barra controlado hasta el suelo.'
        ],
    },
    gemelos: {
        title: 'Elevación de gemelos',
        asset: './technique-gemelos.js', videoVar: 'TECHNIQUE_CALF_VIDEO', posterVar: 'TECHNIQUE_CALF_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 4000,
        cues: [
            'Parte delantera del pie en el borde del escalón y talones libres; baja los talones por debajo del escalón hasta notar el estiramiento, con las rodillas casi rectas.',
            'Sube hasta puntillas empujando con la parte delantera del pie, sin doblar las rodillas ni balancear el torso; apóyate solo para equilibrarte.',
            'Pausa breve arriba apretando el gemelo y baja controlado hasta el estiramiento completo, sin rebotar en la parte baja.'
        ],
    },
    tironCorto: {
        title: 'Tirón Corto de Lanzador',
        asset: './technique-tiron-corto.js', videoVar: 'TECHNIQUE_TIRONCORTO_VIDEO', posterVar: 'TECHNIQUE_TIRONCORTO_POSTER', ratio: '480 / 320',
        durationMs: 8000,
        cues: [
            'Boca arriba con toda la espalda y la cabeza apoyadas sobre un banco alto; el brazo lanzador va por arriba, extendido por detrás de la cabeza pasado el extremo del banco. Trabaja dorsal y pecho, con hombro frontal y tríceps de apoyo.',
            'La mano agarra solo la goma y la pesa cuelga de ella, nunca agarrada en la mano; una sola mano durante todo el gesto.',
            'Mini tirones seguidos de pocos centímetros, subiendo como mucho hasta la altura del resto del cuerpo sobre el banco, con el brazo siempre ahí arriba sin rotar; al bajar, deja que estire del todo por detrás de la cabeza. No es un pullover: la mano nunca llega sobre el pecho.'
        ],
    },
    aperturas: {
        title: 'Aperturas con mancuernas',
        asset: './technique-aperturas.js', videoVar: 'TECHNIQUE_FLY_VIDEO', posterVar: 'TECHNIQUE_FLY_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 6000,
        cues: [
            'Tumbado en banco plano con los pies firmes en el suelo, omóplatos juntos y una mancuerna en cada mano con las palmas mirándose. Trabaja el pecho, con el deltoides frontal de apoyo.',
            'Abre los brazos a los lados a la altura del pecho describiendo un arco amplio, como abrazando un barril, con una flexión ligera de codo que se mantiene igual en todo el recorrido: si el codo se cierra al abrir o al juntar, se convierte en press.',
            'Junta las mancuernas encima del pecho sin que se toquen, pausa breve y baja controlado hasta notar el estiramiento del pecho, sin bajar los codos por debajo del banco ni rebotar.'
        ],
    },
    hollowHold: {
        title: 'Hollow Hold',
        asset: './technique-hollow-hold.js', videoVar: 'TECHNIQUE_HOLLOW_VIDEO', posterVar: 'TECHNIQUE_HOLLOW_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 5000,
        cues: [
            'Boca arriba con la zona lumbar pegada al suelo durante todo el ejercicio: si se despega, sube un poco las piernas o flexiona las rodillas. Trabaja el abdomen, con los oblicuos de apoyo.',
            'Hombros y cabeza ligeramente despegados, brazos extendidos junto a las orejas y piernas rectas y juntas a poca altura, pies en punta: el cuerpo forma una curva suave y larga, como un plátano, no una V.',
            'Es isométrico: mantén la posición apretando el abdomen y respirando sin aguantar el aire; para la serie cuando la lumbar empiece a despegarse.'
        ],
    },
    ruedaAbdominal: {
        title: 'Rueda abdominal',
        asset: './technique-rueda-abdominal.js', videoVar: 'TECHNIQUE_ABWHEEL_VIDEO', posterVar: 'TECHNIQUE_ABWHEEL_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 6000,
        cues: [
            'De rodillas sobre una esterilla, manos agarrando la rueda bajo los hombros y glúteo apretado para que la cadera no se flexione. Trabaja el abdomen, con dorsal y hombros de apoyo.',
            'Rueda hacia delante extendiendo brazos y cadera en una línea larga desde las rodillas hasta las manos, solo hasta donde puedas sin arquear la zona lumbar.',
            'Vuelve rodando hacia las rodillas apretando el abdomen, sin sentarte sobre los talones ni tirar solo de brazos; si la espalda se arquea, acorta el recorrido.'
        ],
    },
    kettlebellSwing: {
        title: 'Kettlebell Swing',
        asset: './technique-kettlebell-swing.js', videoVar: 'TECHNIQUE_KBSWING_VIDEO', posterVar: 'TECHNIQUE_KBSWING_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 6000,
        cues: [
            'Es una bisagra de cadera, no una sentadilla: pies a la anchura de los hombros, cadera hacia atrás con la espalda neutra y las rodillas solo ligeramente flexionadas. Trabaja glúteo e isquios, con dorsal y abdomen de apoyo.',
            'Deja caer la kettlebell entre las piernas con los brazos como cuerdas, pegados al cuerpo, y empuja la cadera hacia delante de golpe hasta extenderla del todo apretando el glúteo.',
            'La pesa sube flotando solo hasta la altura del pecho por el empuje de cadera, sin tirar de brazos ni pasar de ahí; pies plantados sin despegar talones ni puntas.'
        ],
    },
    burpees: {
        title: 'Burpees',
        asset: './technique-burpees.js', videoVar: 'TECHNIQUE_BURPEE_VIDEO', posterVar: 'TECHNIQUE_BURPEE_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 7083,
        cues: [
            'Baja las manos al suelo y salta llevando los pies atrás hasta la plancha, con el cuerpo en línea recta y las manos bajo los hombros. Trabaja pecho, cuádriceps y glúteo, con tríceps, hombros y abdomen de apoyo.',
            'Baja hasta que el pecho toque el suelo en cada repetición, sin hundir ni levantar la cadera.',
            'Empuja con los brazos, salta juntando los pies junto a las manos, ponte de pie y salta con las manos por encima de la cabeza; aterriza suave y enlaza la siguiente repetición.'
        ],
    },
    arranque: {
        title: 'Arranque',
        asset: './technique-arranque.js', videoVar: 'TECHNIQUE_SNATCH_VIDEO', posterVar: 'TECHNIQUE_SNATCH_POSTER', ratio: '360 / 640', width: '240px',
        durationMs: 7000,
        cues: [
            'Agarre ancho, barra sobre el mediopié pegada a las espinillas, espalda neutra y pecho arriba; empuja el suelo con las piernas manteniendo los brazos rectos. Trabaja glúteo, cuádriceps e isquios, con dorsal, trapecio y hombros de apoyo.',
            'Al pasar las rodillas extiende cadera, rodillas y tobillos de golpe, como un salto, encogiendo los hombros; la barra sube pegada al cuerpo en un solo movimiento, sin tirar de brazos.',
            'Métete bajo la barra y recíbela encima de la cabeza con los brazos bloqueados en sentadilla completa, barra sobre la mitad del pie; ponte de pie del todo y baja la barra controlado hasta el suelo.'
        ],
    }
};
function techniquePatternForExercise(name) {
    const n = normalizeSearch(name);
    if (n.includes('sentadilla') && !n.includes('bulgara')) return 'sentadilla';
    if (n.includes('press banca') || n.includes('press de banca')) return 'banca';
    if (n.includes('remo con barra')) return 'remo';
    if (n.includes('dominada')) return 'dominadas';
    if (n.includes('press militar')) return 'militar';
    if (n === 'peso muerto') return 'pesoMuerto';
    if (n.includes('bulgara')) return 'bulgara';
    if (n.includes('elevaciones laterales')) return 'laterales';
    if (n.includes('extension de triceps')) return 'triceps';
    if (n.includes('hip thrust')) return 'hipThrust';
    if (n.includes('prensa de piernas')) return 'prensa';
    if (n === 'plancha') return 'plancha';
    if (n.includes('jalon al pecho')) return 'jalon';
    if (n === 'curl de biceps') return 'curl';
    if (n.includes('fondos en paralelas')) return 'fondos';
    if (n.includes('face pull')) return 'facePull';
    if (n === 'curl martillo') return 'martillo';
    if (n.includes('extension de cuadriceps')) return 'extensionCuadriceps';
    if (n.includes('peso muerto rumano')) return 'rumano';
    if (n.includes('press frances')) return 'pressFrances';
    if (n.includes('curl femoral')) return 'curlFemoral';
    if (n.includes('zancada')) return 'zancadas';
    if (n.includes('press con mancuernas')) return 'pressMancuernas';
    if (n.includes('remo en polea')) return 'remoPolea';
    if (n === 'plancha lateral') return 'planchaLateral';
    if (n.includes('crunch')) return 'crunch';
    if (n.includes('abductores')) return 'abductores';
    if (n.includes('aductores')) return 'aductores';
    if (n.includes('power clean')) return 'powerClean';
    if (n.includes('elevacion de gemelos')) return 'gemelos';
    if (n.includes('tiron corto')) return 'tironCorto';
    if (n.includes('aperturas')) return 'aperturas';
    if (n.includes('hollow hold')) return 'hollowHold';
    if (n.includes('rueda abdominal')) return 'ruedaAbdominal';
    if (n.includes('kettlebell swing')) return 'kettlebellSwing';
    if (n.includes('burpee')) return 'burpees';
    if (n.includes('arranque') || n.includes('snatch')) return 'arranque';
    return null;
}

// Carga diferida del video de tecnica (una vez por patron).
const _techniqueAssetPromises = {};
function loadTechniqueAsset(pat) {
    if (window[pat.videoVar]) return Promise.resolve();
    if (!_techniqueAssetPromises[pat.asset]) {
        _techniqueAssetPromises[pat.asset] = new Promise((resolve, reject) => {
            const sc = document.createElement('script');
            sc.src = pat.asset;
            sc.onload = () => resolve();
            sc.onerror = () => { delete _techniqueAssetPromises[pat.asset]; reject(new Error('technique asset')); };
            document.head.appendChild(sc);
        });
    }
    return _techniqueAssetPromises[pat.asset];
}

// ==========================================
// RONDA 4.21: muñeco de rangos por zona (subpestaña Rangos).
// Víctor rechazó el SVG a mano de la 4.20 («4 palos mal puestos»):
// ahora la figura es una imagen plana generada estilo Symmetry
// (esbelta, contorno blanco, músculos sólidos), segmentada por el
// color semilla de cada zona y recoloreada por canvas con el color
// del rango medio; sin datos = gris oscuro.
// Solo lectura de los datos ya guardados: no toca Firebase.
// ==========================================
const RANK_BODY_ZONES = ['Pecho', 'Espalda', 'Hombros', 'Brazos', 'Piernas', 'Core'];
// RONDA 4.22: desglose por subgrupos musculares (pedido de Victor con
// captura de Symmetry). Cada ejercicio cuenta en su subgrupo PRINCIPAL;
// los compuestos no reparten su rango entre secundarios para no inflar
// subgrupos sin trabajo directo. Abductores/Aductores en Maquina
// entraron en el catalogo en esta misma ronda para que esos dos
// subgrupos puedan tener rango (sin tecnica animada de momento).
const RANK_SUBGROUPS = [
    { zone: 'Piernas', subs: ['Cuádriceps', 'Glúteos', 'Femoral', 'Gemelos', 'Aductores', 'Abductores'] },
    { zone: 'Espalda', subs: ['Dorsal', 'Trapecio'] },
    { zone: 'Pecho', subs: ['Pecho'] },
    { zone: 'Hombros', subs: ['Hombros'] },
    { zone: 'Brazos', subs: ['Bíceps', 'Tríceps'] },
    { zone: 'Core', subs: ['Abdomen', 'Oblicuos'] }
];
const RANK_SUBGROUP_LIST = RANK_SUBGROUPS.flatMap(g => g.subs);
const EXERCISE_SUBGROUP_MAP = {
    'Sentadilla Profunda': 'Cuádriceps', 'Sentadilla Frontal': 'Cuádriceps',
    'Sentadilla Goblet': 'Cuádriceps', 'Sentadilla Búlgara': 'Cuádriceps',
    'Prensa de Piernas': 'Cuádriceps', 'Zancadas': 'Cuádriceps',
    'Extensión de Cuádriceps': 'Cuádriceps',
    'Hip Thrust': 'Glúteos', 'Peso Muerto': 'Glúteos',
    'Peso Muerto Rumano': 'Femoral', 'Curl Femoral': 'Femoral',
    'Elevación de Gemelos': 'Gemelos',
    'Abductores en Máquina': 'Abductores', 'Aductores en Máquina': 'Aductores',
    'Remo con Barra': 'Dorsal', 'Remo con Mancuerna': 'Dorsal',
    'Dominadas': 'Dorsal', 'Jalón al Pecho': 'Dorsal', 'Remo en Polea': 'Dorsal',
    'Tirón Corto de Lanzador': 'Dorsal',
    'Face Pull': 'Trapecio',
    'Press Banca': 'Pecho', 'Press Banca Inclinado': 'Pecho',
    'Press con Mancuernas': 'Pecho', 'Aperturas con Mancuernas': 'Pecho',
    'Fondos en Paralelas': 'Pecho',
    'Press Militar': 'Hombros', 'Elevaciones Laterales': 'Hombros',
    'Curl de Bíceps': 'Bíceps', 'Curl Martillo': 'Bíceps',
    'Extensión de Tríceps': 'Tríceps', 'Press Francés': 'Tríceps',
    'Plancha': 'Abdomen', 'Hollow Hold': 'Abdomen',
    'Crunch Abdominal': 'Abdomen', 'Rueda Abdominal': 'Abdomen',
    'Plancha Lateral': 'Oblicuos'
    // Full Body (Power Clean, Arranque, Kettlebell Swing, Thrusters,
    // Burpees): sin subgrupo; cuentan en el rango global, no tiñen zona.
};
function subgroupForExercise(name) {
    if (EXERCISE_SUBGROUP_MAP[name]) return EXERCISE_SUBGROUP_MAP[name];
    const n = normalizeSearch(name);
    if (n.includes('abductor')) return 'Abductores';
    if (n.includes('aductor')) return 'Aductores';
    if (n.includes('gemelo') || n.includes('pantorrilla') || n.includes('soleo')) return 'Gemelos';
    if (n.includes('femoral') || n.includes('isquio')) return 'Femoral';
    if (n.includes('gluteo') || n.includes('hip thrust') || n.includes('puente')) return 'Glúteos';
    if (n.includes('cuadriceps') || n.includes('sentadilla') || n.includes('prensa') || n.includes('zancada')) return 'Cuádriceps';
    if (n.includes('trapecio') || n.includes('encogimiento') || n.includes('face pull')) return 'Trapecio';
    if (n.includes('dominada') || n.includes('jalon') || n.includes('remo') || n.includes('dorsal') || n.includes('pullover') || n.includes('tiron corto') || n.includes('lanzador')) return 'Dorsal';
    if (n.includes('biceps') || n.includes('curl')) return 'Bíceps';
    if (n.includes('triceps') || n.includes('press frances')) return 'Tríceps';
    if (n.includes('oblicuo') || n.includes('plancha lateral')) return 'Oblicuos';
    if (n.includes('abdominal') || n.includes('crunch') || n.includes('plancha') || n.includes('hollow')) return 'Abdomen';
    if (n.includes('hombro') || n.includes('militar') || n.includes('laterales')) return 'Hombros';
    if (n.includes('pecho') || n.includes('banca') || n.includes('apertura') || n.includes('fondos')) return 'Pecho';
    return null;
}
// Subgrupo de cada pixel de la figura semilla: cada MUSCULO entero va
// pintado en la semilla con un tono propio y separable (segmentacion
// por componentes exactos de la figura, siguiendo el contorno blanco
// de cada musculo), asi el color del rango rellena la forma completa
// del musculo sin cortes rectos ni bloques. La rodilla frontal va en
// gris oscuro en la propia semilla y no se recolorea.
const RANK_SEED_HUES = {
    'Cuádriceps': 210, 'Glúteos': 280, 'Femoral': 160, 'Gemelos': 120,
    'Aductores': 190, 'Abductores': 240, 'Dorsal': 330, 'Trapecio': 300,
    'Pecho': 350, 'Hombros': 10, 'Bíceps': 55, 'Tríceps': 35,
    'Abdomen': 75, 'Oblicuos': 95
};
function rankBodySubgroupForHue(h) {
    let best = null, bestDist = 999;
    for (const [sub, seedHue] of Object.entries(RANK_SEED_HUES)) {
        const dist = Math.min(Math.abs(h - seedHue), 360 - Math.abs(h - seedHue));
        if (dist < bestDist) { bestDist = dist; best = sub; }
    }
    return bestDist <= 14 ? best : null;
}
function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
let _rankBodyAssetPromise = null;
function loadRankBodyAsset() {
    if (window.RANK_BODY_IMAGES) return Promise.resolve();
    if (!_rankBodyAssetPromise) {
        _rankBodyAssetPromise = new Promise((resolve, reject) => {
            const sc = document.createElement('script');
            sc.src = './rank-body.js';
            sc.onload = () => resolve();
            sc.onerror = () => { _rankBodyAssetPromise = null; reject(new Error('rank body asset')); };
            document.head.appendChild(sc);
        });
    }
    return _rankBodyAssetPromise;
}
// Recolorea una imagen semilla: fill(subgrupo) -> hex. Con crop
// [x0,y0,x1,y1] normalizado pinta solo ese recorte (miniaturas), y con
// onlySubgroup deja el resto de zonas en gris.
function paintRankSeed(canvas, view, fill, crop, onlySubgroup) {
    return loadRankBodyAsset().then(() => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const W = img.naturalWidth, H = img.naturalHeight;
            const [cx0, cy0, cx1, cy1] = crop || [0, 0, 1, 1];
            const sx = Math.round(cx0 * W), sy = Math.round(cy0 * H);
            const sw = Math.round((cx1 - cx0) * W), sh = Math.round((cy1 - cy0) * H);
            canvas.width = sw; canvas.height = sh;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
            const data = ctx.getImageData(0, 0, sw, sh);
            const px = data.data;
            const subRgb = {};
            RANK_SUBGROUP_LIST.forEach(s => { subRgb[s] = hexToRgb(fill(s)); });
            const grey = hexToRgb('#3a3a41');
            for (let y = 0; y < sh; y++) {
                for (let x = 0; x < sw; x++) {
                    const i = (y * sw + x) * 4;
                    const r = px[i], g = px[i + 1], b = px[i + 2];
                    const max = Math.max(r, g, b), min = Math.min(r, g, b);
                    const d = max - min;
                    if (max < 30 || d < 28) continue;
                    let h;
                    if (max === r) h = ((g - b) / d) % 6;
                    else if (max === g) h = (b - r) / d + 2;
                    else h = (r - g) / d + 4;
                    h = (h * 60 + 360) % 360;
                    const sub = rankBodySubgroupForHue(h);
                    if (!sub) continue;
                    const [tr, tg, tb] = (onlySubgroup && sub !== onlySubgroup) ? grey : subRgb[sub];
                    const a = Math.min(1, (d / max) * 1.7);
                    const base = max > 215 ? 255 : 0;
                    px[i] = Math.round(base + (tr - base) * a);
                    px[i + 1] = Math.round(base + (tg - base) * a);
                    px[i + 2] = Math.round(base + (tb - base) * a);
                }
            }
            ctx.putImageData(data, 0, 0);
            canvas.dataset.painted = '1';
            resolve();
        };
        img.onerror = () => resolve();
        img.src = window.RANK_BODY_IMAGES[view];
    })).catch(() => {});
}
function paintRankBodyFigure(canvas, view, fill) {
    return paintRankSeed(canvas, view, fill, null, null);
}
// Recorte de la figura para la miniatura circular de cada subgrupo/grupo.
const RANK_THUMB_CROPS = {
    'Cuádriceps': ['frente', 0.22, 0.43, 0.78, 0.70],
    'Glúteos': ['espalda', 0.22, 0.37, 0.78, 0.59],
    'Femoral': ['espalda', 0.22, 0.47, 0.78, 0.72],
    'Gemelos': ['espalda', 0.22, 0.65, 0.78, 0.91],
    'Aductores': ['frente', 0.26, 0.43, 0.74, 0.69],
    'Abductores': ['espalda', 0.22, 0.37, 0.78, 0.61],
    'Dorsal': ['espalda', 0.16, 0.13, 0.84, 0.47],
    'Trapecio': ['espalda', 0.18, 0.11, 0.82, 0.33],
    'Pecho': ['frente', 0.16, 0.13, 0.84, 0.35],
    'Hombros': ['frente', 0.14, 0.13, 0.86, 0.37],
    'Bíceps': ['frente', 0.12, 0.19, 0.88, 0.43],
    'Tríceps': ['espalda', 0.12, 0.19, 0.88, 0.43],
    'Abdomen': ['frente', 0.24, 0.25, 0.76, 0.51],
    'Oblicuos': ['frente', 0.24, 0.25, 0.76, 0.51],
    'Piernas': ['frente', 0.22, 0.43, 0.78, 0.91],
    'Espalda': ['espalda', 0.16, 0.11, 0.84, 0.47],
    'Brazos': ['frente', 0.12, 0.19, 0.88, 0.43],
    'Core': ['frente', 0.24, 0.25, 0.76, 0.51],
    'Full Body': ['frente', 0.14, 0.04, 0.86, 0.96]
};
// Gema propia del rango (SVG, sin assets de terceros).
function rankGemSVG(color) {
    return `<svg class="rank-gem" viewBox="0 0 40 44" aria-hidden="true">
        <path d="M20 2 L34 12 L20 42 L6 12 Z" fill="${color}" opacity="0.92"/>
        <path d="M6 12 H34 M20 2 L14 12 L20 42 L26 12 L20 2" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.6"/>
        <path d="M14 12 H26" stroke="rgba(255,255,255,0.55)" stroke-width="1.6"/>
    </svg>`;
}

// ==========================================
// RONDA 4.3: trabajo especifico profesional.
// ==========================================
// Plantillas por disciplina (estructura Calentamiento / Parte principal /
// Vuelta a la calma). Son solo texto de partida: el usuario las edita.
const ESP_TEMPLATES = {
    'Jabalina': {
        calentamiento: '10 min trote suave + movilidad de hombro y cadera + 4 progresivos',
        principal: '6x lanzamientos técnicos al 70-80% + 4x lanzamientos completos + trabajo de bloqueo',
        vuelta: 'Trote suave 5 min + estiramientos de hombro y cadena posterior'
    },
    'Velocidad': {
        calentamiento: '10 min trote + movilidad + 4x progresivos de 60 m',
        principal: '5x60 m lanzados al 90% (rec. 3 min) + 3x30 m salidas',
        vuelta: 'Trote suave 5 min + estiramientos'
    },
    'Saltos': {
        calentamiento: '10 min trote + movilidad de cadera y tobillo + multisaltos suaves',
        principal: '6x saltos técnicos (longitud/triple) + 4x pliometría',
        vuelta: 'Trote suave 5 min + estiramientos de piernas'
    },
    'Lanzamientos': {
        calentamiento: '10 min trote + movilidad + lanzamientos suaves con balón medicinal',
        principal: '6x lanzamientos técnicos + 4x lanzamientos a máxima intensidad controlada',
        vuelta: 'Trote suave 5 min + estiramientos'
    },
    'Fondo': {
        calentamiento: '10 min trote suave + movilidad',
        principal: 'Rodaje continuo 30-40 min a ritmo cómodo + 4x200 m suaves',
        vuelta: 'Trote suave 5 min + estiramientos'
    },
    'Fuerza': {
        calentamiento: '10 min trote o bici + movilidad general + series de aproximación',
        principal: 'Trabajo de fuerza: 4 ejercicios x 4 series (ver Gimnasio para el detalle)',
        vuelta: 'Trote suave 5 min + estiramientos'
    }
};
// Une los 3 bloques en el campo legacy `contenido` (texto) para que las
// sesiones nuevas se lean igual que las antiguas en el historial.
function buildEspContenido({ calentamiento = '', principal = '', vuelta = '' } = {}) {
    const parts = [];
    if (calentamiento.trim()) parts.push('Calentamiento:\n' + calentamiento.trim());
    if (principal.trim()) parts.push('Parte principal:\n' + principal.trim());
    if (vuelta.trim()) parts.push('Vuelta a la calma:\n' + vuelta.trim());
    return parts.join('\n\n');
}
// ==========================================
// RONDA 4.29: guia tecnica por disciplinas en Trabajo especifico.
// Indice ligero (siempre cargado) + un asset diferido por disciplina
// (guia-*.js, solo datos, transcrito de documentos verificados con
// fuentes). El contenido NO va en Firebase: es igual para todos.
// Datos del usuario, opcionales y nuevos: guiaPerfil{} (fase en
// trabajo y notas por fase) y guia{} dentro de cada sesion de
// especifico[] registrada desde la guia. Los documentos viejos sin
// esos campos cargan igual que antes.
// ==========================================
const ESP_VIEWS = ['guia', 'registrar', 'historial'];
// RONDA 4.31: sub-vistas de Competiciones (Records y evolucion /
// Registrar competicion / Historial), persistidas en navState.
const COMP_VIEWS = ['records', 'registrar', 'historial'];
const GUIA_DISCIPLINAS = [
    { id: 'jabalina', nombre: "Lanzamiento de jabalina", nombreCorto: "Jabalina", icono: 'target', resumen: "Agarre, carrera, cruces, posición, bloqueo, suelta y recuperación", nFases: 7, disciplinaRegistro: 'Jabalina', asset: './guia-jabalina.js', varName: 'GUIA_JABALINA' },
    { id: 'velocidad', nombre: "Velocidad (100 / 200 / 400 m)", nombreCorto: "Velocidad", icono: 'zap', resumen: "Salida, aceleración, velocidad máxima, curva y llegada", nFases: 6, disciplinaRegistro: 'Velocidad', asset: './guia-velocidad.js', varName: 'GUIA_VELOCIDAD' },
    { id: 'vallas', nombre: "Vallas (100/110 y 400 m)", nombreCorto: "Vallas", icono: 'flag', resumen: "Aproximación, batida, pierna de ataque y de paso, ritmo entre vallas", nFases: 7, disciplinaRegistro: 'Velocidad', asset: './guia-vallas.js', varName: 'GUIA_VALLAS' },
    { id: 'medio-fondo', nombre: "Medio fondo y fondo", nombreCorto: "Medio fondo / fondo", icono: 'timer', resumen: "Salida, ritmo, técnica económica, táctica y cierre", nFases: 6, disciplinaRegistro: 'Fondo', asset: './guia-medio-fondo.js', varName: 'GUIA_MEDIO_FONDO' },
    { id: 'marcha', nombre: "Marcha atlética", nombreCorto: "Marcha", icono: 'footprints', resumen: "Contacto, pierna recta, cadera, brazos y legalidad con fatiga", nFases: 7, disciplinaRegistro: 'Fondo', asset: './guia-marcha.js', varName: 'GUIA_MARCHA' },
    { id: 'longitud', nombre: "Salto de longitud", nombreCorto: "Longitud", icono: 'arrow-right', resumen: "Carrera, últimos pasos, batida, vuelo y caída", nFases: 5, disciplinaRegistro: 'Saltos', asset: './guia-longitud.js', varName: 'GUIA_LONGITUD' },
    { id: 'triple', nombre: "Triple salto", nombreCorto: "Triple", icono: 'repeat', resumen: "Carrera, hop, step, jump y caída", nFases: 5, disciplinaRegistro: 'Saltos', asset: './guia-triple.js', varName: 'GUIA_TRIPLE' },
    { id: 'altura', nombre: "Salto de altura", nombreCorto: "Altura", icono: 'arrow-up', resumen: "Carrera recta, curva, batida, franqueo y caída", nFases: 5, disciplinaRegistro: 'Saltos', asset: './guia-altura.js', varName: 'GUIA_ALTURA' },
    { id: 'pertiga', nombre: "Salto con pértiga", nombreCorto: "Pértiga", icono: 'trending-up', resumen: "Carrera, clavada, batida, balanceo, extensión y franqueo", nFases: 7, disciplinaRegistro: 'Saltos', asset: './guia-pertiga.js', varName: 'GUIA_PERTIGA' },
    { id: 'peso', nombre: "Lanzamiento de peso", nombreCorto: "Peso", icono: 'circle-dot', resumen: "Agarre, desplazamiento lineal y giratorio, potencia y entrega", nFases: 6, disciplinaRegistro: 'Lanzamientos', asset: './guia-peso.js', varName: 'GUIA_PESO' },
    { id: 'disco', nombre: "Lanzamiento de disco", nombreCorto: "Disco", icono: 'disc', resumen: "Preparación, entrada, vuelo, posición de potencia y entrega", nFases: 6, disciplinaRegistro: 'Lanzamientos', asset: './guia-disco.js', varName: 'GUIA_DISCO' },
    { id: 'martillo', nombre: "Lanzamiento de martillo", nombreCorto: "Martillo", icono: 'rotate-cw', resumen: "Agarre, volteos, entrada, giros y entrega", nFases: 6, disciplinaRegistro: 'Lanzamientos', asset: './guia-martillo.js', varName: 'GUIA_MARTILLO' }
];
const GUIA_SENSACIONES = [
    { id: 'mal', etiqueta: 'Mal' },
    { id: 'regular', etiqueta: 'Regular' },
    { id: 'bien', etiqueta: 'Bien' },
    { id: 'muy-bien', etiqueta: 'Muy bien' }
];
function guiaDisciplinaMeta(id) { return GUIA_DISCIPLINAS.find(d => d.id === id) || null; }
// Carga diferida generica (mismo patron que loadTechniqueAsset:
// promesa cacheada por asset y borrada si falla, para reintentar).
const _lazyScriptPromises = {};
function loadLazyScript(asset, varName) {
    if (window[varName]) return Promise.resolve(window[varName]);
    if (!_lazyScriptPromises[asset]) {
        _lazyScriptPromises[asset] = new Promise((resolve, reject) => {
            const sc = document.createElement('script');
            sc.src = asset;
            sc.onload = () => window[varName] ? resolve(window[varName]) : reject(new Error('guia asset vacio'));
            sc.onerror = () => { delete _lazyScriptPromises[asset]; reject(new Error('guia asset')); };
            document.head.appendChild(sc);
        });
    }
    return _lazyScriptPromises[asset];
}
// Cita breve visible: primera parte de la etiqueta de la fuente.
function guiaFuenteCorta(fuente) {
    if (!fuente) return '';
    return String(fuente.etiqueta || fuente.id || '').split(/[,—(]/)[0].trim();
}
// Lunes de la semana de una fecha (para filtrar por semana).
function espWeekStart(fechaStr) {
    const d = new Date(fechaStr + 'T12:00:00');
    if (isNaN(d)) return null;
    const day = (d.getDay() + 6) % 7; // lunes = 0
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return d;
}
function espInWeek(fechaStr, week, refDate = new Date()) {
    if (week === 'todas') return true;
    const ws = espWeekStart(fechaStr);
    if (!ws) return false;
    const ref = espWeekStart(refDate.toISOString().split('T')[0]);
    if (!ref) return false;
    const diffWeeks = Math.round((ref - ws) / (7 * 24 * 3600 * 1000));
    if (week === 'esta') return diffWeeks === 0;
    if (week === 'pasada') return diffWeeks === 1;
    if (week === '4') return diffWeeks >= 0 && diffWeeks < 4;
    return true;
}

// ==========================================
// RONDA 4.2: escalas de rango POR EJERCICIO.
// Antes getExerciseProfile() usaba 7 escalas por familia (por palabras
// clave), así que unas elevaciones laterales se medían casi con la misma
// escala que un press de banca. Ahora cada ejercicio del catálogo tiene
// su propia escala [minRatio, maxRatio] en ratio 1RM / peso corporal:
// min = nivel Hierro I, max = nivel OLÍMPICO. Los rangos se reparten
// igual que antes (25 rangos, de Hierro I a Olímpico) y la fórmula del
// 1RM (Epley) y el rango global (media de los 5 mejores) no cambian.
// Criterio de los kilos: barra/máquina = carga total; mancuerna = peso
// de UNA mancuerna (press, remo, curl martillo, aperturas, laterales);
// dominadas/fondos = lastre añadido (no el peso corporal). Los
// ejercicios de tiempo (plancha, hollow...) y Burpees no tienen 1RM y
// no llevan escala: siguen sin rango, como antes. Los ejercicios
// creados por el usuario (no están en esta tabla) usan la escala por
// familia de antes, sin cambios.
// ==========================================
const EXERCISE_RANK_PROFILES = {
    // Piernas — carga total (barra o máquina)
    'Sentadilla Profunda':      { group: 'Pierna / Cadera', minRatio: 0.55, maxRatio: 2.75 },
    'Sentadilla Frontal':       { group: 'Pierna / Cadera', minRatio: 0.45, maxRatio: 2.20 },
    'Sentadilla Goblet':        { group: 'Pierna / Cadera', minRatio: 0.20, maxRatio: 1.00 },
    'Sentadilla Búlgara':       { group: 'Pierna / Cadera', minRatio: 0.25, maxRatio: 1.40 },
    'Peso Muerto':              { group: 'Pierna / Cadera', minRatio: 0.65, maxRatio: 3.10 },
    'Peso Muerto Rumano':       { group: 'Pierna / Cadera', minRatio: 0.50, maxRatio: 2.40 },
    'Hip Thrust':               { group: 'Pierna / Cadera', minRatio: 0.70, maxRatio: 3.30 },
    'Prensa de Piernas':        { group: 'Pierna / Cadera', minRatio: 0.80, maxRatio: 4.00 },
    'Zancadas':                 { group: 'Pierna / Cadera', minRatio: 0.25, maxRatio: 1.30 },
    'Curl Femoral':             { group: 'Pierna / Cadera', minRatio: 0.20, maxRatio: 1.10 },
    'Extensión de Cuádriceps':  { group: 'Pierna / Cadera', minRatio: 0.25, maxRatio: 1.30 },
    'Elevación de Gemelos':     { group: 'Pierna / Cadera', minRatio: 0.40, maxRatio: 2.00 },
    'Abductores en Máquina':    { group: 'Pierna / Cadera', minRatio: 0.20, maxRatio: 1.10 },
    'Aductores en Máquina':     { group: 'Pierna / Cadera', minRatio: 0.20, maxRatio: 1.10 },
    // Pecho — banca total; mancuernas por mancuerna
    'Press Banca':              { group: 'Empuje (Pecho/Hombro)', minRatio: 0.40, maxRatio: 2.15 },
    'Press Banca Inclinado':    { group: 'Empuje (Pecho/Hombro)', minRatio: 0.35, maxRatio: 1.90 },
    'Press con Mancuernas':     { group: 'Empuje (Pecho/Hombro)', minRatio: 0.15, maxRatio: 0.80 },
    'Aperturas con Mancuernas': { group: 'Empuje (Pecho/Hombro)', minRatio: 0.10, maxRatio: 0.60 },
    'Fondos en Paralelas':      { group: 'Empuje (Pecho/Hombro)', minRatio: 0.05, maxRatio: 0.80 },
    // Espalda — barra/máquina total; remo con mancuerna por mancuerna; dominadas = lastre
    'Remo con Barra':           { group: 'Tirón / Potencia', minRatio: 0.40, maxRatio: 1.90 },
    'Remo con Mancuerna':       { group: 'Tirón / Potencia', minRatio: 0.20, maxRatio: 0.90 },
    'Dominadas':                { group: 'Tirón / Potencia', minRatio: 0.05, maxRatio: 0.60 },
    'Jalón al Pecho':           { group: 'Tirón / Potencia', minRatio: 0.40, maxRatio: 1.80 },
    'Remo en Polea':            { group: 'Tirón / Potencia', minRatio: 0.35, maxRatio: 1.70 },
    // Tirón corto de lanzador: tumbado boca arriba con toda la
    // espalda sobre un banco alto; brazo lanzador por arriba (por
    // detrás de la cabeza, no por el lado), mano agarrando la goma
    // con la pesa colgando de ella; mini tirones hacia arriba de
    // pocos centímetros, con el brazo siempre ahí arriba sin rotar,
    // y al bajar dejando estirar para ganar elasticidad. Se registra
    // solo la pesa en kg, la goma no se registra.
    'Tirón Corto de Lanzador':  { group: 'Tirón / Potencia', minRatio: 0.05, maxRatio: 0.55 },
    // Hombros — press total; laterales por mancuerna
    'Press Militar':            { group: 'Empuje (Pecho/Hombro)', minRatio: 0.28, maxRatio: 1.45 },
    'Elevaciones Laterales':    { group: 'Empuje (Pecho/Hombro)', minRatio: 0.05, maxRatio: 0.40 },
    'Face Pull':                { group: 'Tirón / Potencia', minRatio: 0.20, maxRatio: 1.10 },
    // Brazos — barra total; martillo por mancuerna
    'Curl de Bíceps':           { group: 'Tirón / Potencia', minRatio: 0.15, maxRatio: 1.00 },
    'Curl Martillo':            { group: 'Tirón / Potencia', minRatio: 0.15, maxRatio: 0.70 },
    'Extensión de Tríceps':     { group: 'Empuje (Pecho/Hombro)', minRatio: 0.15, maxRatio: 0.80 },
    'Press Francés':            { group: 'Empuje (Pecho/Hombro)', minRatio: 0.15, maxRatio: 0.85 },
    // Core con lastre (los de tiempo no llevan escala)
    'Crunch Abdominal':         { group: 'Core', minRatio: 0.10, maxRatio: 0.60 },
    'Rueda Abdominal':          { group: 'Core', minRatio: 0.10, maxRatio: 0.50 },
    // Full body / potencia — carga total
    'Power Clean':              { group: 'Tirón / Potencia', minRatio: 0.40, maxRatio: 2.00 },
    'Arranque':                 { group: 'Tirón / Potencia', minRatio: 0.35, maxRatio: 1.70 },
    'Kettlebell Swing':         { group: 'Tirón / Potencia', minRatio: 0.20, maxRatio: 0.80 },
    'Thrusters':                { group: 'Tirón / Potencia', minRatio: 0.30, maxRatio: 1.60 }
};

function normalizeSearch(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
// Filtra ejercicios por texto (sin tildes, insensible a mayúsculas).
function filterExercises(names, query) {
    const q = normalizeSearch(query).trim();
    if (!q) return [...names];
    return names.filter(n => normalizeSearch(n).includes(q));
}
// Agrupa una lista de ejercicios por parte del cuerpo; lo no clasificado
// va a "Full Body / Otros". customMap: {nombre: grupo} de localStorage.
function groupExercises(names, customMap = {}) {
    const buckets = {};
    GROUP_ORDER.forEach(g => { buckets[g] = []; });
    (names || []).forEach(n => {
        const g = EXERCISE_GROUP_MAP[n] || customMap[n] || 'Full Body / Otros';
        if (!buckets[g]) buckets[g] = [];
        buckets[g].push(n);
    });
    return GROUP_ORDER.filter(g => buckets[g].length).map(g => ({ group: g, items: buckets[g] }));
}
// Opciones <optgroup> para un <select>, con buscador opcional.
function exerciseOptionsHTML(names, selected, query = '', customMap = {}) {
    const list = filterExercises(names, query);
    return groupExercises(list, customMap).map(({ group, items }) =>
        `<optgroup label="${group}">` + items.map(ej =>
            `<option value="${ej}" ${ej === selected ? 'selected' : ''}>${ej}</option>`).join('') + `</optgroup>`
    ).join('');
}
function fmtMMSS(totalSec) {
    const sec = Math.max(0, Math.round(totalSec || 0));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}
// ¿Es una serie de tiempo? Campo OPCIONAL tiempoSeg (segundos).
function isTimeSeries(s) { return !!(s && s.tiempoSeg != null && parseFloat(s.tiempoSeg) > 0); }
function timeSeriesTotal(series) {
    return (series || []).reduce((a, s) => a + (isTimeSeries(s) ? parseFloat(s.tiempoSeg) || 0 : 0), 0);
}
// Restante de un descanso por hora de fin (segundos, entero hacia arriba).
// paused=true -> devuelve lo guardado al pausar, sin importar la hora.
function computeRestRemaining(endTs, nowTs, paused, pausedRemaining) {
    if (paused) return Math.max(0, Math.round(pausedRemaining || 0));
    if (!endTs) return 0;
    return Math.max(0, Math.ceil((endTs - nowTs) / 1000));
}
// Catálogo guardado + ejercicios base que falten (sin borrar los del usuario).
function mergeCatalogue(stored) {
    const list = Array.isArray(stored) && stored.length ? [...stored] : [...BASE_EXERCISES];
    BASE_EXERCISES.forEach(e => { if (!list.includes(e)) list.push(e); });
    return list;
}

// ---------- RONDA 4.1: helpers puros (sin DOM ni Firebase) ----------
// Claves de localStorage por usuario (bug 2): el uid se añade al final;
// la clave global sin sufijo solo se lee como legado de versiones viejas.
function gymDraftKeyFor(uid) { return GYM_DRAFT_KEY + ':' + (uid || 'anon'); }
function restTimerKeyFor(uid) { return REST_TIMER_KEY + ':' + (uid || 'anon'); }
// Caducidad del borrador (bug 11): mas de 48 h se descarta.
const DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
function isDraftExpired(savedAt, nowTs) {
    if (!savedAt) return false;
    return (nowTs || Date.now()) - savedAt > DRAFT_MAX_AGE_MS;
}

// ---------- RONDA 4.4: recarga en pleno entreno ----------
// Navegacion persistida (solo localStorage, por usuario; anon si no hay
// sesion): pestaña actual + sub-vista de Gimnasio. Al arrancar se restaura
// para no caer siempre en Inicio despues de recargar.
const NAV_STATE_KEY = 'athleticsPro_navState_v1';
// RONDA 4.6 (bug real de la 4.4/4.5): la lista decia 'inicio' pero la
// pestana real es 'dashboard' (id="tab-dashboard" en Index.html), asi
// que isValidNavState() rechazaba SIEMPRE la navegacion guardada y al
// recargar se caia a Inicio aunque hubiera pestaña guardada. La lista
// usa ahora los ids reales y 'inicio' se normaliza a 'dashboard' por
// compatibilidad con estados guardados viejos.
// RONDA 4.18: Tests deja de ser pestaña principal y pasa a sub-vista
// de Gimnasio (Entrenar / Rangos / Tests / Historial / Top). Un estado
// guardado viejo con tab='tests' se migra a Gimnasio > Tests al leerlo.
const APP_TABS = ['dashboard', 'especifico', 'gimnasio', 'competiciones', 'arcade', 'ranking', 'antropometria', 'copia'];
const GYM_VIEWS = ['entrenar', 'rangos', 'tests', 'historial', 'top'];
function navStateKeyFor(uid) { return NAV_STATE_KEY + ':' + (uid || 'anon'); }
function normalizeNavTab(tab) { return tab === 'inicio' ? 'dashboard' : (tab === 'tests' ? 'gimnasio' : tab); }
function normalizeNavState(s) {
    if (!s || typeof s !== 'object') return s;
    if (s.tab === 'tests') return { ...s, tab: 'gimnasio', gymView: 'tests' };
    return { ...s, tab: normalizeNavTab(s.tab) };
}
function isValidNavState(s) {
    return !!s && typeof s === 'object' && APP_TABS.includes(normalizeNavTab(s.tab)) && (!s.gymView || GYM_VIEWS.includes(s.gymView)) && (!s.compView || COMP_VIEWS.includes(s.compView));
}
// Decisión de arranque: con borrador válido, Gimnasio > Entrenar aunque
// estuviera en otra pestaña; sin borrador, la pestaña (y sub-vista)
// guardada; sin nada guardado, Inicio.
function resolveStartupNav(savedNav, hasDraft) {
    if (hasDraft) return { tab: 'gimnasio', gymView: 'entrenar', compView: 'records' };
    if (isValidNavState(savedNav)) { const n = normalizeNavState(savedNav); return { tab: n.tab, gymView: n.gymView || 'entrenar', compView: COMP_VIEWS.includes(n.compView) ? n.compView : 'records' }; }
    return { tab: 'dashboard', gymView: 'entrenar', compView: 'records' };
}
// ¿Se guarda el borrador? Ronda 4.4: basta con estar en pleno entreno y
// tener al menos una tarjeta de ejercicio (aunque sus series estén vacías:
// el usuario ya eligió los ejercicios) o un nombre. Antes exigía series
// con kg/reps/tiempo > 0 o nombre, así que un entreno con ejercicios
// añadidos pero sin rellenar no se guardaba y se perdía al recargar.
// Editando una sesión guardada no se guarda borrador (ver saveDraftNow).
function shouldSaveGymDraft({ isWorkoutActive, isEditingGym, exerciseCount, nombre }) {
    if (!isWorkoutActive || isEditingGym) return false;
    return exerciseCount > 0 || !!(nombre && String(nombre).trim());
}
// Elige el borrador a restaurar entre las claves candidatas (usuario,
// :anon y global legada), en ese orden. Un borrador de otro usuario o
// caducado (> 48 h) no vale; se devuelve también la clave de la que salió
// para migrarlo a la clave del usuario actual.
function selectDraftCandidate(candidates, uid, nowTs) {
    for (const c of candidates || []) {
        let d = null;
        try { d = JSON.parse(c.raw || 'null'); } catch (e) { d = null; }
        if (!d || !Array.isArray(d.ejercicios) || !d.ejercicios.length) continue;
        if (d.userId && uid && d.userId !== uid) continue;
        if (isDraftExpired(d.savedAt, nowTs)) continue;
        return { draft: d, key: c.key };
    }
    return null;
}
// Elige el descanso guardado entre las claves candidatas (usuario,
// :anon y global legada), en ese orden. Un descanso de otro usuario no
// vale; uno caducado tampoco (se devuelve con expired:true para avisar
// una sola vez y limpiar las claves). Un descanso pausado no caduca por
// tiempo: guarda los segundos que quedaban al pausar.
// RONDA 4.5: antes restoreRestTimer() solo miraba la clave del usuario
// actual (o :anon antes de iniciar sesión) y la global; un descanso
// guardado con :<uid> no se encontraba nunca al recargar.
function selectRestCandidate(candidates, uid, nowTs) {
    for (const c of candidates || []) {
        let s = null;
        try { s = JSON.parse(c.raw || 'null'); } catch (e) { s = null; }
        if (!s || typeof s !== 'object') continue;
        if (s.userId && uid && s.userId !== uid) continue;
        if (!s.paused && s.endTs && (nowTs || Date.now()) >= s.endTs) {
            return { rest: s, key: c.key, expired: true };
        }
        if (!s.paused && !s.endTs) continue;
        return { rest: s, key: c.key, expired: false };
    }
    return null;
}
// Elige el estado de navegación guardado entre las claves candidatas
// (usuario, :anon y global legada), en ese orden. Solo vale un estado
// con pestaña y sub-vista conocidas; se devuelve la clave para migrarlo
// a la del usuario actual.
function selectNavStateCandidate(candidates) {
    for (const c of candidates || []) {
        let s = null;
        try { s = JSON.parse(c.raw || 'null'); } catch (e) { s = null; }
        if (!isValidNavState(s)) continue;
        return { nav: normalizeNavState(s), key: c.key };
    }
    return null;
}
// Normaliza UNA serie de gym importada (bug 3): series que no son objetos
// se descartan; el resto conserva kg/reps/tiempoSeg/type/done con defecto.
function normalizeGymSeries(series) {
    if (!Array.isArray(series)) return [];
    return series.filter(s => s && typeof s === 'object').map(s => {
        const out = { type: (s.type === 'warmup' || s.type === 'failure') ? s.type : 'normal', done: s.done === true };
        if (s.tiempoSeg != null && parseFloat(s.tiempoSeg) > 0) out.tiempoSeg = Math.round(parseFloat(s.tiempoSeg));
        if (s.kg != null && s.kg !== '') out.kg = parseFloat(s.kg) || 0;
        if (s.reps != null && s.reps !== '') out.reps = parseInt(s.reps) || 0;
        return out;
    });
}
// Separa series mezcladas peso/tiempo (bug 3): nunca se pierde una serie en
// silencio; el llamador crea una tarjeta por cada grupo no vacio.
function splitMixedSeries(series) {
    const peso = [], tiempo = [];
    (series || []).forEach(s => { (isTimeSeries(s) ? tiempo : peso).push(s); });
    return { peso, tiempo, mixed: peso.length > 0 && tiempo.length > 0 };
}
// Normaliza UNA sesion de gym importada (bug 3): ejercicios siempre array,
// series siempre array. Un ejercicio con series mezcladas se divide en dos
// entradas (misma disciplina, un tipo por entrada) para no perder series.
function normalizeGymSession(ses) {
    if (!ses || typeof ses !== 'object') return null;
    const ejercicios = [];
    (Array.isArray(ses.ejercicios) ? ses.ejercicios : []).forEach(ej => {
        if (!ej || typeof ej !== 'object' || !ej.ejercicio) return;
        const series = normalizeGymSeries(ej.series);
        const { peso, tiempo, mixed } = splitMixedSeries(series);
        if (!mixed) {
            ejercicios.push({ ejercicio: String(ej.ejercicio), rest: ej.rest || '90', tipo: ej.tipo || (tiempo.length ? 'tiempo' : 'peso'), series });
        } else {
            if (peso.length) ejercicios.push({ ejercicio: String(ej.ejercicio), rest: ej.rest || '90', tipo: 'peso', series: peso });
            if (tiempo.length) ejercicios.push({ ejercicio: String(ej.ejercicio), rest: ej.rest || '90', tipo: 'tiempo', series: tiempo });
        }
    });
    return { ...ses, ejercicios };
}
// Resto de discos por lado que no cubre ningun disco exacto (bug 12).
// Reproduce el reparto voraz de renderBarbellPlates con discos de 25 a 1,25.
function calcPlatesRemainder(targetWeight, barWeight) {
    const bar = parseFloat(barWeight) || 0;
    if (!targetWeight || targetWeight <= bar) return { perSide: 0, remainder: 0, plates: [] };
    let perSide = (targetWeight - bar) / 2;
    const catalog = [25, 20, 15, 10, 5, 2.5, 1.25];
    const plates = [];
    for (const w of catalog) {
        while (perSide >= w - 0.01) { plates.push(w); perSide -= w; }
    }
    return { perSide: Math.max(0, perSide), remainder: Math.max(0, perSide), plates };
}
function fmtRemainderKg(v) {
    return String(Math.round(v * 100) / 100).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') || '0';
}
// Secciones que admite un backup parcial (Ronda 4.1).
const BACKUP_SECTION_KEYS = ['especifico', 'gym', 'tests', 'competiciones', 'antropometria'];
// Fusion de un backup parcial sobre los datos actuales (Ronda 4.1): por id,
// los registros del archivo sustituyen a los del mismo id y se anaden los
// nuevos; el resto de secciones NO se toca. Devuelve conteos para el aviso.
function mergeBackupSections(current, incoming) {
    const merged = { ...current };
    const counts = {};
    BACKUP_SECTION_KEYS.forEach(k => {
        if (!Array.isArray(incoming[k])) return;
        // Los registros actuales sin id (legado) no entran en el Map:
        // colisionarian en la clave undefined y se perderian entre si.
        const noId = (Array.isArray(current[k]) ? current[k] : []).filter(x => x && typeof x === 'object' && !x.id);
        const byId = new Map((Array.isArray(current[k]) ? current[k] : []).filter(x => x && typeof x === 'object' && x.id).map(x => [x.id, x]));
        let added = 0, updated = 0;
        incoming[k].forEach(x => {
            if (!x || typeof x !== 'object') return;
            if (byId.has(x.id)) updated++; else added++;
            byId.set(x.id, x);
        });
        merged[k] = [...noId, ...Array.from(byId.values())];
        counts[k] = { added, updated, total: incoming[k].length };
    });
    return { merged, counts };
}

// ==========================================
// APLICACIÓN PRINCIPAL (TRACKER)
// ==========================================
class AthleticsApp {
    constructor() {
        this.currentUser = null;
        this.resetData(); 
        
        this.testChartInstance = null;
        this.dashDoughnutInstance = null;
        this.dashRadarInstance = null;
        this.compChartInstance = null;
        this.gymProgressionChartInstance = null;
        
        // RONDA 4.3: en Tests mandan los de campo/lanzamientos; el 1RM
        // estimado ya se actualiza solo desde las series de gimnasio.
        this.activeTestType = 'lanzamientos';
        this.deferredPrompt = null;

        this.isWorkoutActive = false;
        this.sessionStartTimestamp = null;
        this.sessionClockInterval = null;
        this.restInterval = null;
        this.restRemaining = 0;
        this.restTotal = 90;
        this.restPaused = false;
        // RONDA 2: descanso por hora de fin (sobrevive al 2º plano).
        this.restEndTimestamp = null;
        this.restPausedRemaining = 0;
        this.restExerciseName = 'Descanso';
        this._wakeLock = null;
        this._draftSaveTimer = null;
        this._setTimerInterval = null; // tick de cronometros de series de tiempo
        this._customGroups = {}; // {nombre: grupo}, SOLO localStorage.
        try { this._customGroups = JSON.parse(localStorage.getItem(EXERCISE_GROUPS_KEY) || '{}') || {}; } catch (e) { this._customGroups = {}; }
        this.lastSummaryText = '';
        // MEJORA-V2: estado solo en memoria, nunca se guarda en Firestore.
        this.filters = { especifico: '', gym: '', tests: '', competiciones: '', dashboard: '' };
        this.editing = { type: null, id: null };
        this._gymTopCache = null;
        // RONDA 4.1 (bugs 1, 5, 7, 15): solo se guarda en la nube cuando la
        // carga inicial termino bien; temporizador de ocultar la barra de
        // descanso; 1RM manuales de esta sesion (editarRM); promesa en curso
        // del Top Global; duracion original al editar un entreno (bug 4).
        this._dataLoaded = false;
        this._loadError = null;
        this._restHideTimer = null;
        this._gymTopPromise = null;
        this._gymTopGen = 0;
        this._pendingUserName = null;
        // RONDA 4.3: los 1RM manuales ya no viven en un Set de sesion:
        // se guardan en Firestore en this.data.rmManual (ver recomputeRmBaseFor).
        this._confirmResolve = null;
        this._rmModalExercise = null;
        this._editingTestVerified = false;
        this._editingGymDuration = null;
        this._pickerTarget = null;
        this._pickerNames = [];
        // RONDA 4: sub-vista activa de Gimnasio (entrenar | rangos | tests | historial | top).
        this._gymView = 'entrenar';
        // RONDA 4.4: pestaña actual y borrador pendiente de restaurar
        // (persistidos en localStorage; ver persistNavState/checkGymDraft).
        this._currentTab = 'dashboard';
        // RONDA 4.6: notificacion de descanso (tag + ultimo tramo de 5 s
        // mostrado) y aviso pendiente si el descanso expiro antes de
        // iniciar sesion (el toast no se puede enseñar tras el modal).
        this._restNotifEnabled = false;
        this._restNotifLastBucket = null;
        this._restNotifInstance = null;
        this._restExpiredWhileClosed = false;
        this._pendingDraft = null;
        // RONDA 4.3: filtros del historial especifico.
        this.espFilterDisc = 'todas';
        this.espFilterWeek = 'todas';
        // RONDA 4.29: sub-vista de Especifico y sitio dentro de la
        // guia (disciplina/fase), persistidos en navState. La pantalla
        // de sesion tecnica y su borrador viven solo en memoria.
        this._espView = 'guia';
        this._guiaDisciplina = null;
        this._guiaFase = null;
        this._guiaSesion = false;
        this._guiaDraft = null;
        this._guiaError = null;
        // RONDA 4.31: sub-vista de Competiciones, persistida en navState.
        this._compView = 'records';
        // RONDA 4.33: subpagina del entreno en curso (0..n-1 ejercicios,
        // n = resumen). Solo presentacion: vive en el borrador local y
        // en navState, nunca en Firestore.
        this._woPage = 0;
        this._woMinimized = false;
        this._restNextLabel = '';
        
        const today = new Date().toISOString().split('T')[0];
        ['esp-fecha', 'gym-fecha', 'test-gym-fecha', 'test-lanz-fecha', 'comp-fecha'].forEach(id => {
            const el = document.getElementById(id);
            if(el) el.value = today;
        });

        this.initApp();
    }

    resetData() {
        this.data = { 
            userName: "",
            bodyWeight: 75,
            especifico: [], gym: [], tests: [], competiciones: [], rmBase: {}, rmManual: {},
            ejerciciosCatalogo: [...BASE_EXERCISES],
            customRoutines: [],
            arcadeRecords: {},
            antropometria: [],
            antropometriaPerfil: {},
            // 4.29: perfil de la guia tecnica (opcional; documentos
            // viejos no lo tienen y cargan con {}).
            guiaPerfil: {}
        };
    }

    initApp() {
        // RONDA 4.6: restauracion ANTES de la autenticacion (ver
        // restorePreAuthState): descanso y pestaña se pintan de inmediato
        // desde las claves globales de localStorage, sin esperar a
        // Firebase ni al usuario. Tras iniciar sesion se re-verifica
        // con la clave del usuario y se corrige si hace falta.
        this.restorePreAuthState();
        this.initWoSwipe();
        this.updateAppVersionLabel();
        this.updateRestNotifButton();
        const lanzContainer = document.getElementById('intentos-lanz-container');
        if(lanzContainer) {
            lanzContainer.innerHTML = '';
            for(let i=1; i<=10; i++) lanzContainer.innerHTML += `<div><input type="number" step="0.01" placeholder="Int ${i}" class="test-lanz-val w-full px-2 py-2 text-sm text-center"></div>`;
        }

        const compDiscEl = document.getElementById('comp-disciplina');
        if (compDiscEl) {
            compDiscEl.addEventListener('change', () => this.updateCompeticionForm());
            this.updateCompeticionForm();
        }

        const currentYear = new Date().getFullYear();
        let tempHTML = '<option value="todas">Histórico (Todas)</option>';
        for(let y = currentYear + 1; y >= 2023; y--) { 
            tempHTML += `<option value="${y}">Temporada ${y}</option>`;
        }
        // RONDA 4.3: Tests arranca en lanzamientos (ver setTestType).
        this.setTestType('lanzamientos');
        const selectTemp = document.getElementById('ranking-temporada');
        if(selectTemp) selectTemp.innerHTML = tempHTML;

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
            document.getElementById('btn-install-pwa')?.classList.remove('hidden');
            document.getElementById('btn-install-pwa')?.classList.add('flex');
            this.updateInstallState();
        });
        window.addEventListener('appinstalled', () => {
            this.deferredPrompt = null;
            document.getElementById('btn-install-pwa')?.classList.add('hidden');
            this.updateInstallState();
        });
        this.updateInstallState();

        onAuthStateChanged(auth, async (user) => {
            if (user) {
                this.currentUser = user;
                document.getElementById('auth-modal')?.classList.add('hidden');
                await this.loadUserData();
                // RONDA 4.1 (sospecha 14): si el registro dejo un nombre
                // pendiente y la carga no trajo ninguno, se aplica ahora.
                if (this._pendingUserName && !(this.data.userName && this.data.userName.trim())) {
                    this.data.userName = this._pendingUserName;
                    this._pendingUserName = null;
                    await this.saveToCloud();
                } else {
                    this._pendingUserName = null;
                }

                const displayName = this.data.userName && this.data.userName.trim() !== "" ? this.data.userName : user.email;
                const emailDisp = document.getElementById('user-email-display');
                if (emailDisp) emailDisp.textContent = displayName;
                
                const bwInput = document.getElementById('gym-bodyweight-input');
                if(bwInput) bwInput.value = this.data.bodyWeight || 75;

                this.renderAll();
                this.resetGymFormToDefault();
                // RONDA 4.4: restaura el entreno en curso si lo hay (Gimnasio
                // > Entrenar, automático) o la pestaña donde estaba.
                this.restoreNavState();
                // RONDA 4.6: renderAll()/resetGymFormToDefault() no tocan
                // la barra, pero si el descanso sigue activo tras el
                // inicio de sesion se re-asegura visible aqui (por si el
                // modal de login o un render la hubiera tapado).
                this.ensureRestBarVisible();
                // RONDA 4.6: si el descanso expiro antes de iniciar sesion,
                // el aviso no se pudo enseñar entonces; se enseña ahora,
                // una sola vez.
                if (this._restExpiredWhileClosed) {
                    this._restExpiredWhileClosed = false;
                    this.showToast('Tu descanso terminó mientras la app estaba cerrada', 'info');
                }
            } else {
                this.currentUser = null;
                this._dataLoaded = false;
                this._pendingDraft = null;
                this.resetData();
                document.getElementById('auth-modal')?.classList.remove('hidden');
            }
        });

        document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('auth-email').value;
            const password = document.getElementById('auth-password').value;
            const usernameInput = document.getElementById('auth-username').value.trim();

            if (window.isRegistering) {
                try {
                    await createUserWithEmailAndPassword(auth, email, password);
                    // RONDA 4.1 (sospecha 14): el nombre se guarda en una
                    // variable pendiente ADEMAS de en this.data, porque
                    // onAuthStateChanged/loadUserData puede pisar this.data
                    // antes de que saveToCloud() escriba. Y como es una
                    // cuenta recien creada (sin datos que perder), la carga
                    // se marca como valida antes de guardar.
                    this._pendingUserName = usernameInput || email.split('@')[0];
                    this.data.userName = this._pendingUserName;
                    this._dataLoaded = true;
                    await this.saveToCloud();
                } catch(err) {
                    this.showAuthError("Error al registrar cuenta. Puede que el correo ya exista o la contraseña sea muy corta.");
                }
            } else {
                try {
                    await signInWithEmailAndPassword(auth, email, password);
                } catch(err) {
                    this.showAuthError("Credenciales incorrectas.");
                }
            }
        });

        // RONDA 4.1 (P1-11): al cambiar el modo oscuro del sistema los
        // colores de las graficas se recalculan (renderCharts lee el tema).
        if (window.matchMedia) {
            const mq = window.matchMedia('(prefers-color-scheme: dark)');
            if (mq && mq.addEventListener) mq.addEventListener('change', () => this.renderCharts());
            else if (mq && mq.addListener) mq.addListener(() => this.renderCharts());
        }

        // RONDA 2: al volver a primer plano el descanso y el reloj se
        // recalculan desde su hora de fin/inicio (no desde un contador).
        // RONDA 4.4: al ocultar la página, al recargar o al cerrar, el
        // borrador se guarda de forma SÍNCRONA (el debounce de 400 ms no
        // llega a tiempo si la recarga es inmediata).
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                // RONDA 4.6: al ocultar tambien se persiste el descanso
                // (su clave global) y se fuerza una actualizacion de la
                // notificacion: en 2º plano el tick se ralentiza y la
                // notificacion es la referencia visible que queda.
                this.saveDraftNow(); this.persistNavState(); this.persistRestTimer();
                if (this.restEndTimestamp || this.restPaused) this.showRestNotification(this.restRemaining, { force: true });
                return;
            }
            if (!document.hidden) {
                // RONDA 4.6: al volver se pide al SW que compruebe si hay
                // una version nueva (ademas del update del registro al cargar).
                try { if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); } catch (e) {}
                this.updateRestTimerUI();
                if (this.restEndTimestamp && !this.restPaused && computeRestRemaining(this.restEndTimestamp, Date.now(), false, 0) <= 0) this.finishRestTimer();
                this.requestWakeLock();
            }
        });
        window.addEventListener('beforeunload', () => { this.saveDraftNow(); this.persistNavState(); });
        window.addEventListener('pagehide', () => { this.saveDraftNow(); this.persistNavState(); });
        // RONDA 2: cualquier cambio en el formulario de gym alimenta el borrador.
        document.getElementById('form-gym')?.addEventListener('input', () => this.scheduleDraftSave());
        document.getElementById('form-gym')?.addEventListener('change', () => this.scheduleDraftSave());
        // RONDA 4.5/4.6: el descanso YA se restauro antes de la
        // autenticacion en restorePreAuthState() (claves globales, sin
        // usuario) y se re-verifica tras iniciar sesion en
        // restoreNavState(). No se restaura aqui de nuevo: en este punto
        // currentUser aun es null y la rama caducada enseñaria toasts
        // detras del modal de login.

        document.getElementById('form-especifico')?.addEventListener('submit', (e) => { e.preventDefault(); this.saveEspecifico(); });
        document.getElementById('form-gym')?.addEventListener('submit', (e) => { e.preventDefault(); this.saveGym(); });
        // RONDA 4.33: Enter en un input de serie no debe guardar el
        // entreno desde una subpagina (fecha/nombre viven en el resumen).
        document.getElementById('form-gym')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.matches('input:not([type="submit"])')) e.preventDefault();
        });
        document.getElementById('form-test-gym')?.addEventListener('submit', (e) => { e.preventDefault(); this.saveTestGym(); });
        document.getElementById('form-test-lanz')?.addEventListener('submit', (e) => { e.preventDefault(); this.saveTestLanzamiento(); });
        document.getElementById('form-competicion')?.addEventListener('submit', (e) => { e.preventDefault(); this.saveCompeticion(); });
    }

    // ==========================================
    // CONTROL MANUAL DE INICIO / FIN DE ENTRENAMIENTO
    // ==========================================
    // RONDA 4.1 (bug 2): claves de localStorage con el uid del usuario.
    gymDraftKey() { return gymDraftKeyFor(this.currentUser?.uid); }
    restTimerKey() { return restTimerKeyFor(this.currentUser?.uid); }

    // RONDA 4.4: navegación persistida (solo localStorage, por usuario).
    navStateKey() { return navStateKeyFor(this.currentUser?.uid); }
    persistNavState() {
        // RONDA 4.6: ademas de la clave del usuario se escribe un
        // ESPEJO en la clave global sin sufijo (NAV_STATE_KEY), legible
        // sin usuario: es lo que lee la restauracion pre-auth al
        // arrancar. La clave :<uid> sigue siendo la canonica; el espejo
        // solo sirve para pintar la pestaña antes de iniciar sesion.
        const nav = JSON.stringify({
            tab: this._currentTab || 'dashboard',
            gymView: this._gymView || 'entrenar',
            // RONDA 4.23: subgrupo de Rangos desplegado y grupos abiertos,
            // para no perder el sitio al recargar (solo localStorage).
            rankSubgroup: this._openRankSubgroup || null,
            rankGroups: Array.isArray(this._openRankGroups) ? this._openRankGroups : null,
            // RONDA 4.29: sub-vista de Especifico y sitio en la guia.
            espView: ESP_VIEWS.includes(this._espView) ? this._espView : 'guia',
            // RONDA 4.31: sub-vista de Competiciones.
            compView: COMP_VIEWS.includes(this._compView) ? this._compView : 'records',
            // RONDA 4.33: subpagina del entreno (respaldo del borrador).
            woPage: Number.isInteger(this._woPage) ? this._woPage : 0,
            guiaDisciplina: guiaDisciplinaMeta(this._guiaDisciplina) ? this._guiaDisciplina : null,
            guiaFase: (typeof this._guiaFase === 'string' && this._guiaFase) ? this._guiaFase : null,
            savedAt: Date.now()
        });
        try { localStorage.setItem(this.navStateKey(), nav); } catch (e) {}
        try { localStorage.setItem(NAV_STATE_KEY, nav); } catch (e) {}
    }
    readNavState() {
        // RONDA 4.5: como el borrador, se buscan las tres claves en orden
        // (usuario, :anon, global legada) y la encontrada migra a la del
        // usuario actual. Antes solo se leía la clave del usuario, así que
        // una navegación guardada como anon no se encontraba al recargar.
        if (!this.currentUser) return null;
        const keys = [this.navStateKey(), NAV_STATE_KEY + ':anon', NAV_STATE_KEY];
        const candidates = keys.map(k => {
            let raw = null;
            try { raw = localStorage.getItem(k); } catch (e) {}
            return { key: k, raw };
        });
        const found = selectNavStateCandidate(candidates);
        if (!found) return null;
        // RONDA 4.6: solo se borra el duplicado :anon; el espejo
        // global se CONSERVA (es la copia pre-auth de la proxima
        // recarga; persistNavState lo reescribe en cada cambio).
        candidates.forEach(c => {
            if (c.key === found.key) return;
            if (c.key === NAV_STATE_KEY + ':anon' && c.raw) { try { localStorage.removeItem(c.key); } catch (e) {} }
        });
        if (found.key !== this.navStateKey()) {
            try {
                localStorage.setItem(this.navStateKey(), JSON.stringify(found.nav));
                localStorage.setItem(NAV_STATE_KEY, JSON.stringify(found.nav));
                localStorage.removeItem(NAV_STATE_KEY + ':anon');
            } catch (e) {}
        }
        return found.nav;
    }

    // RONDA 4.6: restauracion ANTES de la autenticacion. Se ejecuta
    // sincrona en initApp(), sin esperar a Firebase ni al usuario:
    // lee SOLO las claves globales (sin sufijo) de descanso y
    // navegacion, y si hay un borrador valido en las claves globales
    // decide ir a Gimnasio > Entrenar. Pinta la barra de descanso con
    // los segundos que quedaban y la pestaña correcta de inmediato.
    // Tras iniciar sesion, restoreNavState() re-verifica todo con la
    // clave :<uid> y corrige si el espejo era de otro usuario o estaba
    // caducado. Un descanso caducado se limpia en silencio aqui (sin
    // toast detras del modal) y se avisa tras iniciar sesion.
    restorePreAuthState() {
        try {
            const rawRest = localStorage.getItem(REST_TIMER_KEY);
            if (rawRest) {
                let snap = null;
                try { snap = JSON.parse(rawRest); } catch (e) { snap = null; }
                if (snap && (snap.endTs || snap.paused)) {
                    const expired = !snap.paused && snap.endTs && snap.endTs <= Date.now();
                    if (expired) {
                        this.clearRestTimerKeys();
                        this._restExpiredWhileClosed = true;
                    } else {
                        this.applyRestSnapshot(snap);
                    }
                }
            }
        } catch (e) {}
        try {
            const rawNav = localStorage.getItem(NAV_STATE_KEY);
            let savedNav = null;
            try { savedNav = JSON.parse(rawNav || 'null'); } catch (e) { savedNav = null; }
            const hasDraft = this.hasGymDraftPreAuth();
            const nav = resolveStartupNav(savedNav, hasDraft);
            if (savedNav) this.applyRankNavState(savedNav);
            this.applyNavStateLight(nav.tab, nav.gymView, { ...(savedNav || {}), compView: nav.compView });
        } catch (e) {}
    }
    // ¿Hay un borrador valido sin saber el usuario? Lee las claves
    // globales (:anon y global) con selectDraftCandidate(uid=null): un
    // borrador de otro usuario no se puede descartar aqui (no hay uid),
    // pero se re-verifica tras iniciar sesion antes de restaurarlo.
    hasGymDraftPreAuth() {
        try {
            const keys = [GYM_DRAFT_KEY + ':anon', GYM_DRAFT_KEY];
            const candidates = keys.map(k => {
                let raw = null;
                try { raw = localStorage.getItem(k); } catch (e) {}
                return { key: k, raw };
            });
            return !!selectDraftCandidate(candidates, null, Date.now());
        } catch (e) { return false; }
    }
    // Pinta una pestaña (y sub-vista de Gimnasio) SIN renderizar nada:
    // solo clases hidden/active y estado en memoria. Es lo que usa la
    // restauracion pre-auth; el render completo lo hace switchTab()
    // tras iniciar sesion. No persiste: no debe pisar la clave del
    // usuario con :anon antes de saber quien es.
    applyNavStateLight(tab, gymView, nav) {
        const n = normalizeNavState({ tab, gymView });
        const t = n.tab || 'dashboard';
        const gv = GYM_VIEWS.includes(n.gymView) ? n.gymView : 'entrenar';
        this._currentTab = t;
        this._gymView = gv;
        // RONDA 4.29: sitio en Especifico/guia (validado; lo
        // desconocido cae a la guia/disciplinas, nunca a blanco).
        this.applyEspNavState(nav);
        document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
        document.getElementById(`tab-${t}`)?.classList.remove('hidden');
        document.querySelectorAll('.tab-btn, .bottom-nav-btn, .more-nav-btn').forEach(btn => {
            const active = btn.dataset.target === t;
            btn.classList.toggle('active', active);
            if (active) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
        });
        document.querySelectorAll('.gym-subtab[data-gym-view]').forEach(btn => {
            const active = btn.dataset.gymView === gv;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        GYM_VIEWS.forEach(v => {
            document.getElementById(`gym-view-${v}`)?.classList.toggle('hidden', v !== gv);
        });
        this.paintEspViewLight();
        // RONDA 4.31: sitio en Competiciones (validado; desconocido
        // cae a Records, nunca a blanco).
        this._compView = (nav && COMP_VIEWS.includes(nav.compView)) ? nav.compView : 'records';
        this.paintCompViewLight();
    }
    // RONDA 4.29: valida y fija sub-vista de Especifico + disciplina/
    // fase de la guia desde el navState guardado, sin pintar contenido
    // (eso lo hace switchEspView/renderGuia tras iniciar sesion). La
    // fase se comprueba contra el asset al cargarlo: si ya no existe,
    // se cae a la lista de fases de esa disciplina.
    applyEspNavState(nav) {
        if (!nav || typeof nav !== 'object') return;
        this._espView = ESP_VIEWS.includes(nav.espView) ? nav.espView : 'guia';
        this._guiaDisciplina = guiaDisciplinaMeta(nav.guiaDisciplina) ? nav.guiaDisciplina : null;
        this._guiaFase = (this._guiaDisciplina && typeof nav.guiaFase === 'string' && /^[a-z0-9-]+$/.test(nav.guiaFase)) ? nav.guiaFase : null;
        this._guiaSesion = false;
        this._guiaDraft = null;
    }
    // Pinta solo el segmentado y los contenedores de Especifico.
    paintEspViewLight() {
        const view = ESP_VIEWS.includes(this._espView) ? this._espView : 'guia';
        document.querySelectorAll('.esp-subtab').forEach(btn => {
            const active = btn.dataset.espView === view;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        ESP_VIEWS.forEach(v => {
            document.getElementById(`esp-view-${v}`)?.classList.toggle('hidden', v !== view);
        });
    }
    // RONDA 4.31: pinta solo el segmentado y los contenedores de
    // Competiciones, sin renderizar (restauracion pre-auth).
    paintCompViewLight() {
        const view = COMP_VIEWS.includes(this._compView) ? this._compView : 'records';
        document.querySelectorAll('.comp-subtab').forEach(btn => {
            const active = btn.dataset.compView === view;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        COMP_VIEWS.forEach(v => {
            document.getElementById(`comp-view-${v}`)?.classList.toggle('hidden', v !== view);
        });
    }
    // Si hay descanso activo o pausado, la barra debe estar visible:
    // ni el modal de login, ni el banner de borrador, ni renderAll, ni
    // resetGymFormToDefault la ocultan (ninguno la toca), pero si algun
    // camino futuro la escondiera, aqui se vuelve a enseñar con el
    // tiempo correcto. El banner de borrador vive dentro de la pestaña
    // Gimnasio (en flujo normal), nunca encima de la barra fija.
    ensureRestBarVisible() {
        if (!this.restEndTimestamp && !this.restPaused) return;
        document.getElementById('rest-timer-bar')?.classList.remove('hidden');
        this.updateRestTimerUI();
    }
    // RONDA 4.23: restaura el subgrupo/grupos de Rangos desplegados
    // desde el estado de navegación guardado (validando nombres).
    applyRankNavState(nav) {
        if (!nav || typeof nav !== 'object') return;
        this._openRankSubgroup = RANK_SUBGROUP_LIST.includes(nav.rankSubgroup) ? nav.rankSubgroup : null;
        this._openRankGroups = Array.isArray(nav.rankGroups)
            ? nav.rankGroups.filter(z => RANK_BODY_ZONES.includes(z) || z === 'Full Body') : null;
    }
    // RONDA 4.4: arranque tras iniciar sesión. Con borrador válido, el
    // entreno se restaura AUTOMÁTICAMENTE (Gimnasio > Entrenar); sin él,
    // se vuelve a la pestaña (y sub-vista) donde estaba; sin nada
    // guardado, Inicio (que es donde arranca el HTML por defecto).
    // RONDA 4.5: es el ÚNICO punto de restauración tras iniciar sesión
    // (antes el descanso se intentaba restaurar en initApp, sin usuario).
    // Si la restauración automática del borrador falla, NO se deja a
    // Víctor en Inicio con el banner escondido en Gimnasio: se enseña
    // el banner para que pueda continuar a mano.
    restoreNavState() {
        // RONDA 4.33: la subpagina guardada en navState es el respaldo;
        // si el borrador trae la suya, manda el borrador.
        const navPre = this.readNavState();
        if (navPre && Number.isInteger(navPre.woPage)) this._woPage = navPre.woPage;
        const draft = this.checkGymDraft({ showBanner: false });
        if (draft) {
            let ok = false;
            try { ok = this.restoreGymDraft(); } catch (e) { ok = false; }
            if (ok) return;
            this.showDraftBanner();
            return;
        }
        // Sin borrador: un descanso suelto (sin entreno) también se
        // restaura, no solo el que viene dentro del borrador.
        this.restoreRestTimer();
        const nav = this.readNavState();
        if (!nav) return;
        this.applyRankNavState(nav);
        // Se fija la sub-vista ANTES de cambiar de pestaña: switchTab()
        // persiste el estado al entrar, y si _gymView aún fuera
        // 'entrenar' guardaría la sub-vista vieja antes de corregirla.
        if (nav.tab === 'gimnasio') this._gymView = nav.gymView || 'entrenar';
        // RONDA 4.29: idem con Especifico/guia, antes de persistir.
        this.applyEspNavState(nav);
        // RONDA 4.31: idem con la sub-vista de Competiciones.
        this._compView = COMP_VIEWS.includes(nav.compView) ? nav.compView : 'records';
        this.switchTab(nav.tab);
        if (nav.tab === 'gimnasio') this.switchGymView(nav.gymView || 'entrenar');
    }

    // Guarda el borrador del entreno en curso de forma sincrona (bug 6):
    // se usa antes de vaciar el formulario al editar desde Historial.
    saveDraftNow() {
        if (this._draftSaveTimer) clearTimeout(this._draftSaveTimer);
        // RONDA 4.4: editando una sesión guardada no se toca el borrador
        // (collectGymDraft devuelve null y borraría el que se guardó antes
        // de editar), y sin entreno en curso tampoco se toca el borrador
        // pendiente: un beforeunload con el entreno aún sin continuar lo
        // borraría antes de que Víctor pudiera retomarlo.
        if (this.editing?.type === 'gym' || !this.isWorkoutActive) return;
        const draft = this.collectGymDraft();
        // RONDA 4.6: ademas de la clave del usuario se escribe el espejo
        // global (sin sufijo), legible sin usuario para la decision
        // pre-auth (¿hay entreno? -> Gimnasio > Entrenar). Al borrar,
        // se borra tambien el espejo para que no resucite.
        try {
            if (draft) {
                const raw = JSON.stringify(draft);
                localStorage.setItem(this.gymDraftKey(), raw);
                localStorage.setItem(GYM_DRAFT_KEY, raw);
            } else {
                localStorage.removeItem(this.gymDraftKey());
                localStorage.removeItem(GYM_DRAFT_KEY);
            }
        } catch (e) {}
    }

    async startGymWorkout() {
        sfx.init();
        sfx.playCheck();

        // RONDA 4.4: si hay un entreno sin terminar pendiente, NO se borra
        // en silencio (bug 9 de la 4.1). "Cancelar" del modal = seguir con
        // el entreno anterior; "Empezar uno nuevo" lo descarta.
        if (this._pendingDraft) {
            const ok = await this.showConfirm({
                title: 'Tienes un entreno sin terminar',
                message: 'Hay un entreno sin terminar guardado. Si empiezas uno nuevo, se descartará. Si prefieres seguir con él, pulsa Cancelar.',
                confirmText: 'Empezar uno nuevo',
                danger: true
            });
            if (!ok) { this.restoreGymDraft(); return; }
            this.clearGymDraft();
        }

        const preSelect = document.getElementById('gym-pre-routine-select')?.value || '';
        this.isWorkoutActive = true;

        document.getElementById('gym-preworkout-launcher')?.classList.add('hidden');
        document.getElementById('gym-active-workspace')?.classList.remove('hidden');

        const today = new Date().toISOString().split('T')[0];
        const dateEl = document.getElementById('gym-fecha');
        if (dateEl) dateEl.value = today;

        if (preSelect) {
            const activeSelect = document.getElementById('gym-routine-select');
            if (activeSelect) activeSelect.value = preSelect;
            this.cargarRutinaPlantilla();
        } else {
            this.resetGymFormToDefault();
        }

        document.getElementById('gym-draft-banner')?.classList.add('hidden');
        // RONDA 4.1 (bug 9): empezar un entreno nuevo descarta el borrador
        // viejo (si se queria continuar, ya se habria usado "Continuar").
        this.clearGymDraft();
        this._woPage = 0;
        this._woMinimized = false;
        this.renderWoPager();
        this.startSessionClock();
        this.showToast("⏱️ ¡Entrenamiento iniciado! Cronómetro en marcha");
    }

    async cancelGymWorkout() {
        const ok = await this.showConfirm({ title: '¿Cancelar el entrenamiento?', message: 'Se descartarán las series sin guardar.', confirmText: 'Cancelar entreno', danger: true });
        if (!ok) return;
        this.clearGymDraft();
        this.stopSessionClock();
        this.stopRestTimer();
        this.isWorkoutActive = false;
        this.resetGymFormToDefault();

        document.getElementById('gym-active-workspace')?.classList.add('hidden');
        document.getElementById('gym-preworkout-launcher')?.classList.remove('hidden');
        this._woPage = 0;
        this._woMinimized = false;
        this.renderWoPager();
        this.showToast("Entrenamiento cancelado");
    }

    startSessionClock(startTs = null) {
        this.stopSessionClock();
        // RONDA 2: si se pasa una hora de inicio (restaurar borrador) se
        // respeta; si no, empieza ahora. El reloj es Date.now() - inicio,
        // asi que no se desvia en segundo plano.
        this.sessionStartTimestamp = startTs || Date.now();
        this.sessionClockInterval = setInterval(() => {
            const el = document.getElementById('gym-session-timer');
            if (!el || !this.sessionStartTimestamp) return;
            const elapsedSec = Math.floor((Date.now() - this.sessionStartTimestamp) / 1000);
            const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
            const secs = String(elapsedSec % 60).padStart(2, '0');
            el.textContent = `${mins}:${secs}`;
        }, 1000);
    }

    stopSessionClock() {
        if (this.sessionClockInterval) clearInterval(this.sessionClockInterval);
        this.sessionClockInterval = null;
        this.sessionStartTimestamp = null;
        const el = document.getElementById('gym-session-timer');
        if (el) el.textContent = '00:00';
    }

    // ==========================================
    // RONDA 2: BORRADOR DEL ENTRENO (solo localStorage)
    // El entreno en curso se guarda solo en el movil cada vez que
    // cambia algo. NUNCA se sube a Firestore hasta pulsar Guardar,
    // asi que un borrador a medias no puede sobrescribir la nube.
    // ==========================================
    scheduleDraftSave() {
        if (!this.isWorkoutActive || this.editing?.type === 'gym') return;
        if (this._draftSaveTimer) clearTimeout(this._draftSaveTimer);
        this._draftSaveTimer = setTimeout(() => {
            const draft = this.collectGymDraft();
            try {
                if (draft) localStorage.setItem(this.gymDraftKey(), JSON.stringify(draft));
                else localStorage.removeItem(this.gymDraftKey());
            } catch (e) {}
        }, 400);
    }

    collectGymDraft() {
        if (!this.isWorkoutActive) return null;
        const ejercicios = [];
        document.querySelectorAll('#gym-ejercicios-container .gym-ex-card').forEach(card => {
            const ejNombre = card.querySelector('.gym-ej-nombre')?.value;
            if (!ejNombre) return;
            const series = [];
            card.querySelectorAll('.serie-row').forEach(row => {
                const setType = row.dataset.settype || 'normal';
                const done = row.dataset.done === 'true';
                if (!row.querySelector('.serie-kg')) {
                    series.push({ tiempoSeg: Math.round(this.getRowTimeSec(row)), type: setType, done });
                } else {
                    series.push({
                        kg: row.querySelector('.serie-kg').value,
                        reps: row.querySelector('.serie-reps').value,
                        type: setType, done
                    });
                }
            });
            ejercicios.push({
                ejercicio: ejNombre,
                rest: card.querySelector('.gym-ex-rest')?.value || '90',
                tipo: this.cardExerciseType(card),
                series
            });
        });
        const nombre = document.getElementById('gym-nombre')?.value || '';
        // RONDA 4.4: basta con tener ejercicios añadidos (aunque sus series
        // estén vacías) o un nombre: antes exigía kg/reps/tiempo > 0 y un
        // entreno con ejercicios elegidos pero sin rellenar no se guardaba.
        if (!shouldSaveGymDraft({
            isWorkoutActive: this.isWorkoutActive,
            isEditingGym: this.editing?.type === 'gym',
            exerciseCount: ejercicios.length,
            nombre
        })) return null;
        const restSnap = this.restSnapshot();
        return {
            v: 1, savedAt: Date.now(),
            userId: this.currentUser?.uid || null,
            fecha: document.getElementById('gym-fecha')?.value || '',
            nombre, sessionStartTimestamp: this.sessionStartTimestamp,
            ejercicios, rest: restSnap,
            // RONDA 4.33: subpagina en la que estaba (solo borrador local).
            page: Number.isInteger(this._woPage) ? this._woPage : 0
        };
    }

    // Foto actual del descanso (hora de fin absoluta, no contador).
    // null si no hay descanso activo ni pausado.
    restSnapshot() {
        if (!this.restEndTimestamp && !this.restPaused) return null;
        return {
            endTs: this.restEndTimestamp, total: this.restTotal,
            exercise: this.restExerciseName, paused: this.restPaused,
            pausedRemaining: this.restPausedRemaining
        };
    }

    // RONDA 4.5: actualiza SOLO la foto del descanso dentro del borrador
    // ya guardado, sin reconstruirlo desde el formulario. Se llama cada
    // vez que el descanso cambia (inicia, pausa, reanuda, +15 s): antes
    // solo se llamaba a persistRestTimer(), así que si se recargaba sin
    // tocar el formulario el borrador traía rest:null (o una foto vieja)
    // y el descanso no se restauraba. No crea un borrador si no lo hay.
    syncDraftRest() {
        if (!this.isWorkoutActive || this.editing?.type === 'gym') return;
        let raw = null;
        try { raw = localStorage.getItem(this.gymDraftKey()); } catch (e) {}
        if (!raw) return;
        let draft = null;
        try { draft = JSON.parse(raw); } catch (e) { return; }
        if (!draft || typeof draft !== 'object') return;
        draft.rest = this.restSnapshot();
        draft.savedAt = Date.now();
        try { localStorage.setItem(this.gymDraftKey(), JSON.stringify(draft)); } catch (e) {}
        // RONDA 4.6: el espejo global lleva la misma foto del descanso.
        try {
            const gRaw = localStorage.getItem(GYM_DRAFT_KEY);
            if (gRaw) {
                const g = JSON.parse(gRaw);
                if (g && typeof g === 'object') {
                    g.rest = this.restSnapshot();
                    g.savedAt = Date.now();
                    localStorage.setItem(GYM_DRAFT_KEY, JSON.stringify(g));
                }
            }
        } catch (e) {}
    }

    // Lo contrario: el descanso terminó o se canceló, así que el borrador
    // ya no debe guardar su foto. Sin esto, un descanso cancelado a mano
    // resucitaba al recargar porque el borrador guardaba su hora de fin.
    clearDraftRest() {
        let raw = null;
        try { raw = localStorage.getItem(this.gymDraftKey()); } catch (e) {}
        if (!raw) return;
        let draft = null;
        try { draft = JSON.parse(raw); } catch (e) { return; }
        if (!draft || typeof draft !== 'object' || !draft.rest) return;
        draft.rest = null;
        draft.savedAt = Date.now();
        try { localStorage.setItem(this.gymDraftKey(), JSON.stringify(draft)); } catch (e) {}
        // RONDA 4.6: limpiar la foto tambien en el espejo global.
        try {
            const gRaw = localStorage.getItem(GYM_DRAFT_KEY);
            if (gRaw) {
                const g = JSON.parse(gRaw);
                if (g && typeof g === 'object' && g.rest) {
                    g.rest = null;
                    g.savedAt = Date.now();
                    localStorage.setItem(GYM_DRAFT_KEY, JSON.stringify(g));
                }
            }
        } catch (e) {}
    }

    clearGymDraft() {
        if (this._draftSaveTimer) clearTimeout(this._draftSaveTimer);
        this._pendingDraft = null;
        // RONDA 4.4: se borran también las claves :anon y global legada,
        // para que un borrador huérfano no resucite en el próximo arranque.
        try {
            localStorage.removeItem(this.gymDraftKey());
            localStorage.removeItem(GYM_DRAFT_KEY + ':anon');
            localStorage.removeItem(GYM_DRAFT_KEY);
        } catch (e) {}
        document.getElementById('gym-draft-banner')?.classList.add('hidden');
    }

    checkGymDraft({ showBanner = true } = {}) {
        if (!this.currentUser) return null;
        const uid = this.currentUser.uid;
        // RONDA 4.4: se buscan las tres claves en orden (usuario, :anon,
        // global legada). Un borrador guardado como anon antes de iniciar
        // sesión ya no queda huérfano: se migra a la clave del usuario.
        const keys = [this.gymDraftKey(), GYM_DRAFT_KEY + ':anon', GYM_DRAFT_KEY];
        const candidates = keys.map(k => {
            let raw = null;
            try { raw = localStorage.getItem(k); } catch (e) {}
            return { key: k, raw };
        });
        const found = selectDraftCandidate(candidates, uid, Date.now());
        // Limpieza: si no hay borrador valido, todo lo que haya es
        // caducado, de otro usuario o vacio y se borra (incluido el
        // espejo global). Si lo hay, solo se borra el duplicado :anon:
        // el espejo global se CONSERVA (RONDA 4.6, copia pre-auth).
        candidates.forEach(c => {
            if (found && c.key === found.key) return;
            if (!found || c.key === GYM_DRAFT_KEY + ':anon') {
                if (c.raw) { try { localStorage.removeItem(c.key); } catch (e) {} }
            }
        });
        if (!found) { this._pendingDraft = null; return null; }
        const draft = found.draft;
        if (found.key !== this.gymDraftKey()) {
            try {
                localStorage.setItem(this.gymDraftKey(), JSON.stringify(draft));
                localStorage.setItem(GYM_DRAFT_KEY, JSON.stringify(draft));
                localStorage.removeItem(GYM_DRAFT_KEY + ':anon');
            } catch (e) {}
        }
        this._pendingDraft = draft;
        if (showBanner) this.showDraftBanner();
        return draft;
    }

    // Enseña el banner "Entreno sin terminar" (con su texto). Solo se usa
    // cuando la restauración automática no ha podido hacerse: en el
    // arranque normal de la 4.4 el borrador se restaura solo y el banner
    // se esconde, no se enseña. RONDA 4.5: antes checkGymDraft() enseñaba
    // el banner siempre que había borrador, así que si restoreGymDraft()
    // fallaba en silencio Víctor se quedaba en Inicio con el aviso
    // escondido dentro de la pestaña Gimnasio.
    showDraftBanner() {
        const draft = this._pendingDraft;
        if (!draft) return;
        const banner = document.getElementById('gym-draft-banner');
        const text = document.getElementById('gym-draft-text');
        if (!banner) return;
        const when = draft.savedAt ? new Date(draft.savedAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        if (text) text.textContent = `Entreno sin terminar${draft.nombre ? ` «${draft.nombre}»` : ''} · ${draft.ejercicios.length} ejercicio(s)${when ? ` · guardado ${when}` : ''}.`;
        banner.classList.remove('hidden');
    }

    // Devuelve true si el entreno se restauró y false si no se pudo
    // (RONDA 4.5: antes no devolvía nada, así que un fallo silencioso
    // dejaba a Víctor en Inicio con el banner escondido en Gimnasio).
    restoreGymDraft() {
        const draft = this._pendingDraft;
        // RONDA 4.1 (bug 2): el borrador debe ser del usuario actual.
        if (!draft || (draft.userId && this.currentUser && draft.userId !== this.currentUser.uid)) return false;
        try {
            // RONDA 4: el banner vive por encima de las sub-pestanas, asi que
            // "Continuar" debe llevar a la sub-vista Entrenar (PLAN-V4 §3.3).
            // La sub-vista se fija ANTES de cambiar de pestaña para que el
            // persistNavState() de switchTab() no guarde la vieja.
            this._gymView = 'entrenar';
            this.switchTab('gimnasio');
            this.switchGymView('entrenar');
            document.getElementById('gym-draft-banner')?.classList.add('hidden');
            this.isWorkoutActive = true;
            // RONDA 4.4: el borrador ya es el entreno en vivo; se marca como
            // consumido para que "Empezar" no vuelva a preguntar por él y el
            // guardado en vivo tome el relevo.
            this._pendingDraft = null;
            document.getElementById('gym-preworkout-launcher')?.classList.add('hidden');
            document.getElementById('gym-active-workspace')?.classList.remove('hidden');
            if (draft.fecha) document.getElementById('gym-fecha').value = draft.fecha;
            document.getElementById('gym-nombre').value = draft.nombre || '';
            const container = document.getElementById('gym-ejercicios-container');
            if (container) container.innerHTML = '';
            (draft.ejercicios || []).forEach(ej => {
                this.agregarEjercicioGym(ej.ejercicio, ej.series || [], ej.rest || '90', ej.tipo || null);
            });
            this.startSessionClock(draft.sessionStartTimestamp || Date.now());
            // Descanso que estaba activo al salir: se restaura con su hora
            // de fin. RONDA 4.5: si el borrador no trae foto del descanso
            // (rest:null), se intenta la clave propia del descanso, que es
            // siempre más fresca que la foto del borrador.
            if (draft.rest) {
                if (!this.applyRestSnapshot(draft.rest)) {
                    // RONDA 4.4 (bug 10 de la 4.1): el descanso terminó con
                    // la app cerrada; no desaparece en silencio. Se avisa
                    // una sola vez y se limpia la foto para que no vuelva
                    // a intentarse en el próximo arranque.
                    this.showToast('El descanso terminó mientras la app estaba cerrada', 'info');
                    this.clearDraftRest();
                    try {
                        localStorage.removeItem(this.restTimerKey());
                        localStorage.removeItem(REST_TIMER_KEY + ':anon');
                        localStorage.removeItem(REST_TIMER_KEY);
                    } catch (e) {}
                }
            } else {
                this.restoreRestTimer();
            }
            // RONDA 4.33: volver a la misma subpagina (borrador manda;
            // si es un borrador viejo sin page, la de navState).
            if (Number.isInteger(draft.page)) this._woPage = draft.page;
            this._woMinimized = false;
            this.updateLiveGymStats();
            this.renderWoPager();
            this.showToast('Entreno recuperado donde lo dejaste', 'success');
            return true;
        } catch (e) {
            return false;
        }
    }

    // Aplica una foto de descanso (del borrador o de la clave del
    // descanso): hora de fin absoluta si está activo, segundos guardados
    // si estaba pausado. Devuelve false si la foto venía caducada.
    // El tick arranca siempre que haya un descanso activo restaurado.
    applyRestSnapshot(snap) {
        if (!snap) return false;
        this._restNextLabel = '';
        this.restTotal = snap.total || 90;
        this.restExerciseName = snap.exercise || 'Descanso';
        if (snap.paused) {
            this.restPaused = true;
            this.restPausedRemaining = Math.max(0, Math.round(snap.pausedRemaining || 0));
            this.restEndTimestamp = null;
            document.getElementById('rest-timer-bar')?.classList.remove('hidden');
            const exLabel = document.getElementById('rest-timer-exercise');
            if (exLabel) exLabel.textContent = this.restExerciseName;
            this.updateRestTimerUI();
            this.persistRestTimer();
            // RONDA 4.6: un descanso pausado restaurado tambien retoma
            // su notificacion ("En pausa"), sin volver a pedir permiso.
            this._restNotifLastBucket = null;
            this.showRestNotification(this.restPausedRemaining, { force: true, paused: true });
            return true;
        }
        if (snap.endTs && snap.endTs > Date.now()) {
            this.restPaused = false;
            this.restEndTimestamp = snap.endTs;
            document.getElementById('rest-timer-bar')?.classList.remove('hidden');
            const exLabel = document.getElementById('rest-timer-exercise');
            if (exLabel) exLabel.textContent = this.restExerciseName;
            this.updateRestTimerUI();
            this.persistRestTimer();
            this.startRestTick();
            this.requestWakeLock();
            // RONDA 4.6: al restaurar un descanso (recarga) la
            // notificacion retoma con lo que queda, sin volver a pedir
            // permiso (solo si ya estaba concedido).
            this._restNotifLastBucket = null;
            this.showRestNotification(computeRestRemaining(this.restEndTimestamp, Date.now(), false, 0), { force: true });
            return true;
        }
        return false;
    }

    discardGymDraft() {
        this.clearGymDraft();
        this.showToast('Borrador descartado', 'info');
    }

    // ==========================================
    // LÓGICA DE RANGOS (HIERRO -> OLÍMPICO)
    // ==========================================
    getExerciseProfile(ejName) {
        // RONDA 4.2: primero la escala propia del ejercicio (tabla
        // EXERCISE_RANK_PROFILES, por nombre exacto, sin tildes ni
        // mayúsculas). Si no está —ejercicio creado por el usuario— se
        // usa la escala por familia de antes, sin cambios.
        const key = String(ejName || '').trim().toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const exact = Object.entries(EXERCISE_RANK_PROFILES).find(([name]) =>
            name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === key);
        if (exact) return { group: exact[1].group, minRatio: exact[1].minRatio, maxRatio: exact[1].maxRatio };
        const lower = ejName.toLowerCase();
        if (lower.includes('sentadilla') && !lower.includes('búlgara') && !lower.includes('bulgara')) {
            return { group: 'Pierna / Cadera', minRatio: 0.55, maxRatio: 2.75 };
        }
        if (lower.includes('muerto') || lower.includes('deadlift')) {
            return { group: 'Pierna / Cadera', minRatio: 0.65, maxRatio: 3.10 };
        }
        if (lower.includes('thrust') || lower.includes('prensa')) {
            return { group: 'Pierna / Cadera', minRatio: 0.70, maxRatio: 3.30 };
        }
        if (lower.includes('búlgara') || lower.includes('bulgara') || lower.includes('zancada') || lower.includes('gemelo') || lower.includes('femoral') || lower.includes('cuádriceps')) {
            return { group: 'Pierna / Cadera', minRatio: 0.30, maxRatio: 1.65 };
        }
        if (lower.includes('banca') || lower.includes('bench') || lower.includes('pecho') || lower.includes('fondos')) {
            return { group: 'Empuje (Pecho/Hombro)', minRatio: 0.40, maxRatio: 2.15 };
        }
        if (lower.includes('militar') || lower.includes('hombro') || lower.includes('press')) {
            return { group: 'Empuje (Pecho/Hombro)', minRatio: 0.28, maxRatio: 1.45 };
        }
        return { group: 'Tirón / Potencia', minRatio: 0.38, maxRatio: 1.95 };
    }

    getBest1RMForExercise(ejName, customData = null) {
        // RONDA 4.3: el mejor 1RM es un MAXIMO (rmBase, series, tests): un
        // test verificado que ya actualizo rmBase no cuenta dos veces.
        const source = customData || this.data;
        let best = parseFloat(source.rmBase?.[ejName]) || 0;

        if (source.gym) {
            source.gym.forEach(ses => {
                ses.ejercicios?.forEach(e => {
                    if (e.ejercicio === ejName) {
                        e.series?.forEach(s => {
                            if (isTimeSeries(s)) return; // plancha, etc.: sin 1RM
                            const est = (parseFloat(s.kg) || 0) * (1 + 0.0333 * (parseInt(s.reps) || 0));
                            if (est > best) best = est;
                        });
                    }
                });
            });
        }

        if (source.tests) {
            source.tests.forEach(t => {
                if (t.tipo === 'gimnasio' && t.ejercicio === ejName && t.resultado > best) {
                    best = parseFloat(t.resultado);
                }
            });
        }

        return Math.round(best * 10) / 10;
    }

    calculateExerciseRank(ejName, oneRM, bodyWeight = 75) {
        const bw = Math.max(35, parseFloat(bodyWeight) || 75);
        const profile = this.getExerciseProfile(ejName);
        if (!oneRM || oneRM <= 0) {
            return {
                index: -1,
                name: 'Sin Rango',
                tier: 'Unranked',
                color: '#71717a',
                bg: 'rgba(39,39,42,0.5)',
                border: '#3f3f46',
                progress: 0,
                ratio: 0,
                nextTargetKg: Math.round(profile.minRatio * bw),
                group: profile.group
            };
        }

        const ratio = oneRM / bw;
        const normalized = (ratio - profile.minRatio) / (profile.maxRatio - profile.minRatio);
        const clamped = Math.max(0, Math.min(1, normalized));
        const exactLevel = clamped * (RANK_TIERS.length - 1);
        const index = Math.min(RANK_TIERS.length - 1, Math.floor(exactLevel));
        const tierObj = RANK_TIERS[index];

        let progress = 100;
        let nextTargetKg = oneRM;
        if (index < RANK_TIERS.length - 1) {
            const stepProgress = (exactLevel - index) * 100;
            progress = Math.max(6, Math.min(99, Math.round(stepProgress)));
            const nextRatio = profile.minRatio + ((index + 1) / (RANK_TIERS.length - 1)) * (profile.maxRatio - profile.minRatio);
            nextTargetKg = Math.ceil(nextRatio * bw);
        }

        return {
            index,
            ...tierObj,
            progress,
            ratio: ratio.toFixed(2),
            nextTargetKg,
            group: profile.group
        };
    }

    // RONDA 4.1 (bug 7): recalcula rmBase SOLO para los ejercicios dados,
    // desde gym + tests actuales. Asi, al editar a la baja o borrar una
    // sesion, el 1RM base puede bajar (antes solo subia). Los 1RM puestos
    // a mano con editarRM() en esta sesion se conservan como suelo.
    recomputeRmBaseFor(names) {
        (names || []).forEach(ej => {
            if (!ej) return;
            let best = 0;
            (this.data.gym || []).forEach(ses => (ses.ejercicios || []).forEach(e => {
                if (e.ejercicio !== ej) return;
                (e.series || []).forEach(s => {
                    if (isTimeSeries(s)) return;
                    const est = (parseFloat(s.kg) || 0) * (1 + 0.0333 * (parseInt(s.reps) || 0));
                    if (est > best) best = est;
                });
            }));
            (this.data.tests || []).forEach(t => {
                if (t.tipo === 'gimnasio' && t.ejercicio === ej) {
                    const v = parseFloat(t.resultado) || 0;
                    if (v > best) best = v;
                }
            });
            // RONDA 4.3: el suelo manual es this.data.rmManual, que se
            // guarda en Firestore y sobrevive a recargas y a borrar tests.
            const manual = parseFloat(this.data.rmManual?.[ej]) || 0;
            const next = Math.max(best, manual);
            if (next > 0) this.data.rmBase[ej] = Math.round(next * 10) / 10;
            else delete this.data.rmBase[ej];
        });
    }

    async updateBodyweight() {
        const input = document.getElementById('gym-bodyweight-input');
        const val = parseFloat(input.value);
        if (!isNaN(val) && val >= 35 && val <= 250) {
            this.data.bodyWeight = val;
            await this.saveToCloud();
            this.renderOlympicRanks();
            this.renderGymTopGlobal();
            this.showToast(`Peso corporal actualizado: ${val} kg`);
        }
    }

    renderOlympicRanks() {
        const bw = this.data.bodyWeight || 75;
        const muscleGrid = document.getElementById('gym-muscle-ranks-grid');
        if (!muscleGrid) return;

        const muscleBuckets = {
            'Pierna / Cadera': [],
            'Empuje (Pecho/Hombro)': [],
            'Tirón / Potencia': []
        };
        const rankedIndices = [];
        // RONDA 4.17: índices de rango por zona del cuerpo (grupos de
        // EXERCISE_GROUPS + grupo personalizado si lo hay) para teñir
        // el muñeco de Rangos. Full Body no tiñe una zona concreta.
        const zoneIndices = {};
        RANK_BODY_ZONES.forEach(z => { zoneIndices[z] = []; });
        // RONDA 4.22: indices por subgrupo muscular.
        const subgroupIndices = {};
        RANK_SUBGROUP_LIST.forEach(s => { subgroupIndices[s] = []; });
        // RONDA 4.23: info por ejercicio para listar, al tocar un
        // subgrupo, todos los ejercicios que trabajan esa zona.
        const exerciseRankInfo = {};

        // RONDA 4.24: sin lista general duplicada abajo; cada ejercicio
        // se ve dentro de su subgrupo (y los Full Body, en su grupo).
        // Aqui solo se calcula la info de rango por ejercicio.
        this.data.ejerciciosCatalogo.forEach(ej => {
            const best1RM = this.getBest1RMForExercise(ej);
            const rank = this.calculateExerciseRank(ej, best1RM, bw);
            if (rank.index >= 0) {
                rankedIndices.push(rank.index);
                if (muscleBuckets[rank.group]) muscleBuckets[rank.group].push(rank.index);
                const zone = EXERCISE_GROUP_MAP[ej] || this._customGroups?.[ej];
                if (zoneIndices[zone]) zoneIndices[zone].push(rank.index);
                const sub = subgroupForExercise(ej);
                if (sub && subgroupIndices[sub]) subgroupIndices[sub].push(rank.index);
            }
            exerciseRankInfo[ej] = { rank, best1RM, sub: subgroupForExercise(ej) };
        });
        // RONDA 4.22: tarjetas de grupo desplegables estilo Symmetry
        // (captura de Victor): grupo con rango medio y contador
        // subgrupos con rango/total; dentro, tarjeta por subgrupo con
        // miniatura circular de la zona, rango en su color o SIN RANGO
        // en gris, y gema del rango a la derecha. Las 3 tarjetas
        // resumen anteriores quedan integradas en estos grupos.
        const meanTier = (idx) => idx && idx.length
            ? RANK_TIERS[Math.round(idx.reduce((a, b) => a + b, 0) / idx.length)] : null;
        const solidOf = (tier) => !tier ? '#26262b' : (tier.isOlympic ? '#d9a521' : tier.color);
        this._rankSubgroupTier = {};
        RANK_SUBGROUP_LIST.forEach(s => { this._rankSubgroupTier[s] = meanTier(subgroupIndices[s]); });
        this._rankZoneTier = {};
        // Rango del grupo = media de los rangos de sus subgrupos con datos
        // (asi Hombros no hereda el Face Pull, que cuenta en Trapecio).
        RANK_SUBGROUPS.forEach(({ zone, subs }) => {
            const subMeans = subs.map(s => subgroupIndices[s]).filter(a => a.length)
                .map(a => a.reduce((x, y) => x + y, 0) / a.length);
            this._rankZoneTier[zone] = subMeans.length
                ? RANK_TIERS[Math.round(subMeans.reduce((a, b) => a + b, 0) / subMeans.length)] : null;
        });
        // RONDA 4.23: al tocar un subgrupo se despliegan TODOS los
        // ejercicios que trabajan esa zona (mapeo ejercicio->subgrupo),
        // con su rango o SIN RANGO y su Técnica donde exista. El
        // subgrupo abierto se persiste para no perder el sitio.
        const openSub = RANK_SUBGROUP_LIST.includes(this._openRankSubgroup) ? this._openRankSubgroup : null;
        const exerciseRows = (list, zoneLabel) => {
            if (!list.length) return '<div class="rank-sub-empty">Sin ejercicios para esta zona en el catálogo.</div>';
            return list.map(ej => {
                const { rank, best1RM } = exerciseRankInfo[ej];
                const hasTech = !!techniquePatternForExercise(ej);
                const nextText = rank.index < 0
                    ? `Primer rango a los ${rank.nextTargetKg} kg`
                    : (rank.index < RANK_TIERS.length - 1
                        ? `Sig: ${RANK_TIERS[rank.index + 1].name} (${rank.nextTargetKg} kg)`
                        : '🏅 ¡Rango Olímpico Máximo!');
                const barStyle = rank.isOlympic
                    ? `width: ${rank.progress}%; background-color: var(--gold);`
                    : `width: ${rank.progress}%; background-color: ${rank.color};`;
                return `<div class="rank-sub-exercise" data-exercise="${ej}">
                    <div class="rank-sub-ex-head">
                        <span class="rank-sub-ex-name">${ej}</span>
                        <span class="rank-sub-ex-pill" style="background:${rank.bg};color:${rank.color};border:1px solid ${rank.border}">${rank.index >= 0 ? rank.name.toUpperCase() : 'SIN RANGO'}</span>
                    </div>
                    <div class="rank-sub-ex-meta">Trabaja: <strong>${zoneLabel}</strong>${best1RM > 0 ? ` · 1RM: <strong>${best1RM} kg</strong> · ${rank.ratio}× PC` : ' · Sin marca todavía'}</div>
                    ${EXERCISE_NOTES[ej] ? `<div class="rank-sub-ex-note">${escapeHtml(EXERCISE_NOTES[ej])}</div>` : ''}
                    <div class="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1.5"><div class="h-full rounded-full transition-all duration-500" style="${barStyle}"></div></div>
                    <div class="text-[10px] text-zinc-500 mt-1">${nextText}</div>
                    ${hasTech ? `<button type="button" onclick="app.toggleTechnique(this.closest('.rank-sub-exercise'))" class="gym-technique-btn px-2.5 py-1 text-[11px] font-black rounded-lg border transition mt-1.5" aria-expanded="false"><i data-lucide="play" class="w-3.5 h-3.5"></i> Técnica</button>
                    <div class="gym-technique hidden mt-1.5" aria-live="polite"></div>` : ''}
                </div>`;
            }).join('');
        };
        const byRankDesc = (a, b) => (exerciseRankInfo[b].rank.index - exerciseRankInfo[a].rank.index)
            || a.localeCompare(b, 'es');
        const subExerciseRows = (s) => exerciseRows(
            this.data.ejerciciosCatalogo
                .filter(ej => exerciseRankInfo[ej] && exerciseRankInfo[ej].sub === s)
                .sort(byRankDesc), s);
        muscleGrid.innerHTML = RANK_SUBGROUPS.map(({ zone, subs }, gi) => {
            const zTier = this._rankZoneTier[zone];
            const withRank = subs.filter(s => this._rankSubgroupTier[s]).length;
            // Grupo abierto: el guardado, o Piernas por defecto; si hay
            // un subgrupo abierto, su grupo va abierto siempre.
            const open = Array.isArray(this._openRankGroups)
                ? (this._openRankGroups.includes(zone) || subs.includes(openSub))
                : (gi === 0 || subs.includes(openSub));
            const subCards = subs.map(s => {
                const tier = this._rankSubgroupTier[s];
                const col = solidOf(tier);
                const subOpen = openSub === s;
                const exCount = this.data.ejerciciosCatalogo
                    .filter(ej => exerciseRankInfo[ej] && exerciseRankInfo[ej].sub === s).length;
                return `<div class="rank-sub-card" data-subgroup="${s}" style="border-color:${tier ? tier.border : '#2c2c31'};background:linear-gradient(135deg, ${tier ? tier.bg : 'rgba(39,39,42,0.35)'}, rgba(0,0,0,0.25))">
                    <button type="button" class="rank-sub-head" onclick="app.toggleRankSubgroup(this)" aria-expanded="${subOpen}" aria-label="Ver ejercicios de ${s}">
                        <span class="rank-sub-thumb"><canvas class="rank-thumb-canvas" data-thumb="${s}"></canvas></span>
                        <span class="rank-sub-text">
                            <span class="rank-sub-name">${s}</span>
                            <span class="rank-sub-rank" style="color:${tier ? col : '#8b8b93'}">${tier ? tier.name.toUpperCase() : 'SIN RANGO'}</span>
                            <span class="rank-sub-hint">${exCount} ejercicio${exCount === 1 ? '' : 's'} · toca para ${subOpen ? 'cerrar' : 'verlos'}</span>
                        </span>
                        ${tier ? rankGemSVG(col) : ''}
                        <i data-lucide="chevron-${subOpen ? 'up' : 'down'}" class="w-5 h-5 rank-sub-chevron"></i>
                    </button>
                    <div class="rank-sub-exercises ${subOpen ? '' : 'hidden'}">${subOpen ? subExerciseRows(s) : ''}</div>
                </div>`;
            }).join('');
            return `<div class="rank-group-card" data-zone="${zone}" style="border-color:${zTier ? zTier.border : '#2c2c31'};background:linear-gradient(135deg, ${zTier ? zTier.bg : 'rgba(39,39,42,0.35)'}, rgba(0,0,0,0.25))">
                <button type="button" class="rank-group-head" onclick="app.toggleRankGroup(this)" aria-expanded="${open}">
                    <span class="rank-group-thumb"><canvas class="rank-thumb-canvas" data-thumb="${zone}"></canvas></span>
                    <span class="rank-sub-text">
                        <span class="rank-group-name">${zone}</span>
                        <span class="rank-sub-rank" style="color:${zTier ? solidOf(zTier) : '#8b8b93'}">${zTier ? zTier.name.toUpperCase() : 'SIN RANGO'} <span class="rank-group-count">· ${withRank}/${subs.length}</span></span>
                    </span>
                    <i data-lucide="chevron-${open ? 'up' : 'down'}" class="w-6 h-6 rank-group-chevron"></i>
                </button>
                <div class="rank-group-body ${open ? '' : 'hidden'}">${subCards}</div>
            </div>`;
        }).join('') + (() => {
            // RONDA 4.24: los ejercicios sin subgrupo (Full Body: power
            // clean, arranque, kettlebell swing, thrusters, burpees y
            // personalizados sin zona) no desaparecen con la lista de
            // abajo: viven en su propio grupo desplegable.
            const fbList = this.data.ejerciciosCatalogo
                .filter(ej => exerciseRankInfo[ej] && !exerciseRankInfo[ej].sub)
                .sort(byRankDesc);
            if (!fbList.length) return '';
            const fbIndices = fbList.map(ej => exerciseRankInfo[ej].rank.index).filter(i => i >= 0);
            const fbTier = meanTier(fbIndices);
            const fbOpen = Array.isArray(this._openRankGroups) && this._openRankGroups.includes('Full Body');
            return `<div class="rank-group-card" data-zone="Full Body" style="border-color:${fbTier ? fbTier.border : '#2c2c31'};background:linear-gradient(135deg, ${fbTier ? fbTier.bg : 'rgba(39,39,42,0.35)'}, rgba(0,0,0,0.25))">
                <button type="button" class="rank-group-head" onclick="app.toggleRankGroup(this)" aria-expanded="${fbOpen}">
                    <span class="rank-group-thumb"><canvas class="rank-thumb-canvas" data-thumb="Full Body"></canvas></span>
                    <span class="rank-sub-text">
                        <span class="rank-group-name">Full Body</span>
                        <span class="rank-sub-rank" style="color:${fbTier ? solidOf(fbTier) : '#8b8b93'}">${fbTier ? fbTier.name.toUpperCase() : 'SIN RANGO'} <span class="rank-group-count">· ${fbIndices.length}/${fbList.length}</span></span>
                        <span class="rank-sub-hint">${fbList.length} ejercicio${fbList.length === 1 ? '' : 's'} · toca para ${fbOpen ? 'cerrar' : 'verlos'}</span>
                    </span>
                    <i data-lucide="chevron-${fbOpen ? 'up' : 'down'}" class="w-6 h-6 rank-group-chevron"></i>
                </button>
                <div class="rank-group-body ${fbOpen ? '' : 'hidden'}"><div class="rank-sub-exercises">${exerciseRows(fbList, 'Full Body')}</div></div>
            </div>`;
        })();
        // RONDA 4.23: paneles de técnica de la lista del subgrupo abierto
        // (el vídeo no se carga hasta abrir cada panel).
        muscleGrid.querySelectorAll('.rank-sub-exercise').forEach(row => this.renderTechnique(row));
        safeCreateIcons();
        // Miniaturas: recorte de la figura con solo su zona en color.
        muscleGrid.querySelectorAll('.rank-thumb-canvas').forEach(c => {
            const name = c.dataset.thumb;
            const cropDef = RANK_THUMB_CROPS[name];
            if (!cropDef) return;
            const [view, x0, y0, x1, y1] = cropDef;
            const isZone = RANK_BODY_ZONES.includes(name);
            paintRankSeed(c, view,
                (sub) => solidOf(this._rankSubgroupTier[sub]),
                [x0, y0, x1, y1],
                (isZone || name === 'Full Body') ? null : name);
        });

        // RONDA 4.17: muñeco frontal/trasero teñido por zona.
        this.renderRankBody(subgroupIndices);

        const globalBadge = document.getElementById('gym-global-rank-badge');
        const globalCard = document.getElementById('gym-global-card');
        const globalTitle = document.getElementById('gym-global-rank-title');
        const globalSub = document.getElementById('gym-global-rank-sub');
        if (!globalBadge || !globalTitle || !globalSub) return;

        if (rankedIndices.length === 0) {
            globalTitle.textContent = 'Hierro I (Sin Marcas)';
            globalTitle.className = 'text-2xl sm:text-3xl font-black text-zinc-400 mt-0.5';
            globalTitle.style.color = '#a1a1aa';
            globalBadge.style.borderColor = '#3f3f46';
            globalBadge.style.background = 'rgba(39,39,42,0.4)';
            globalBadge.className = 'w-16 h-16 rounded-2xl border-2 flex flex-col items-center justify-center shadow-lg';
            globalBadge.innerHTML = `<i data-lucide="shield" class="w-7 h-7 text-zinc-400"></i>`;
            globalSub.textContent = 'Completa tu primer entrenamiento para desbloquear tu rango global';
            if (globalCard) { globalCard.style.borderColor = '#3f3f46'; globalCard.style.background = 'rgba(39,39,42,0.35)'; }
        } else {
            const sorted = [...rankedIndices].sort((a, b) => b - a);
            const topSlice = sorted.slice(0, Math.min(5, sorted.length));
            const globalIdx = Math.round(topSlice.reduce((a, b) => a + b, 0) / topSlice.length);
            const gTier = RANK_TIERS[globalIdx];

            globalTitle.textContent = gTier.name;
            if (gTier.isOlympic) {
                globalTitle.className = 'text-2xl sm:text-3xl font-black mt-0.5';
                globalTitle.style.color = 'var(--gold)';
                globalBadge.className = 'w-16 h-16 rounded-2xl border-2 flex flex-col items-center justify-center shadow-lg rank-olympic-chromatic';
                globalBadge.innerHTML = `<i data-lucide="crown" class="w-8 h-8 text-white"></i>`;
            } else {
                globalTitle.className = 'text-2xl sm:text-3xl font-black mt-0.5';
                globalTitle.style.color = gTier.color;
                globalBadge.style.borderColor = gTier.border;
                globalBadge.style.background = gTier.bg;
                globalBadge.className = 'w-16 h-16 rounded-2xl border-2 flex flex-col items-center justify-center shadow-lg';
                globalBadge.innerHTML = `<i data-lucide="trophy" class="w-8 h-8" style="color: ${gTier.color}"></i>`;
            }
            if (globalCard) { const gc = gTier.isOlympic ? '#d9a521' : gTier.color; globalCard.style.borderColor = gc; globalCard.style.background = `linear-gradient(135deg, ${gTier.bg}, rgba(0,0,0,0.25))`; }
            globalSub.textContent = `Promedio de tus ${topSlice.length} mejores ejercicios · Peso corporal: ${bw} kg`;
        }
        safeCreateIcons();
    }

    // RONDA 4.22: figura plana frente/espalda con botón de girar, cada
    // SUBGRUPO en el color sólido de su rango medio (cuádriceps, femoral,
    // glúteos, gemelos, aductores, abductores, dorsal, trapecio, bíceps,
    // tríceps, abdomen, oblicuos...). subgroupIndices: {subgrupo: [índices]}.
    renderRankBody(subgroupIndices) {
        const panel = document.getElementById('gym-rank-body');
        if (!panel) return;
        const subTier = {};
        RANK_SUBGROUP_LIST.forEach(s => {
            const idx = subgroupIndices?.[s] || [];
            subTier[s] = idx.length
                ? RANK_TIERS[Math.round(idx.reduce((a, b) => a + b, 0) / idx.length)]
                : null;
        });
        const solid = (tier) => !tier ? '#26262b' : (tier.isOlympic ? '#d9a521' : tier.color);
        const fill = (sub) => solid(subTier[sub]);
        const chips = RANK_SUBGROUPS.map(({ zone, subs }) =>
            `<div class="rank-body-chip-row"><span class="rank-body-chip-zone">${zone}</span>` +
            subs.map(s => {
                const tier = subTier[s];
                return `<span class="rank-body-chip" style="border-color:${tier ? tier.border : '#3f3f46'}">
                    <span class="rank-body-dot" style="background:${solid(tier)}"></span>
                    ${s} · <strong style="color:${tier ? solid(tier) : '#a1a1aa'}">${tier ? tier.name : 'Sin rango'}</strong>
                </span>`;
            }).join('') + `</div>`
        ).join('');
        const scaleTiers = [...new Map(RANK_TIERS.map(t => [t.tier, t])).values()];
        const scale = scaleTiers.map(t =>
            `<span class="rank-body-scale-item"><span class="rank-body-dot" style="background:${solid(t)}"></span>${t.tier}</span>`
        ).join('');
        panel.innerHTML = `
            <button type="button" class="rank-body-flip" onclick="app.flipRankBody()" aria-label="Girar la figura para ver la espalda" title="Girar">
                <i data-lucide="rotate-3d" class="w-6 h-6"></i>
            </button>
            <div class="rank-body-fig" data-view="frente"><canvas class="rank-body-canvas" data-view="frente" role="img" aria-label="Figura de frente con cada subgrupo muscular en el color de su rango"></canvas></div>
            <div class="rank-body-fig hidden" data-view="espalda"><canvas class="rank-body-canvas" data-view="espalda" role="img" aria-label="Figura de espaldas con cada subgrupo muscular en el color de su rango"></canvas></div>
            <div class="rank-body-caption" id="rank-body-caption">Frente</div>
            <div class="rank-body-chips">${chips}</div>
            <div class="rank-body-scale">${scale}</div>`;
        panel.querySelectorAll('.rank-body-canvas').forEach(c => paintRankBodyFigure(c, c.dataset.view, fill));
        safeCreateIcons();
    }

    // RONDA 4.22: despliega/pliega la tarjeta de un grupo muscular.
    // RONDA 4.23: el estado se persiste para no perder el sitio.
    toggleRankGroup(btn) {
        const card = btn.closest('.rank-group-card');
        if (!card) return;
        const body = card.querySelector('.rank-group-body');
        const nowHidden = body.classList.toggle('hidden');
        btn.setAttribute('aria-expanded', String(!nowHidden));
        const chev = btn.querySelector('.rank-group-chevron');
        if (chev) {
            const icon = document.createElement('i');
            icon.setAttribute('data-lucide', nowHidden ? 'chevron-down' : 'chevron-up');
            icon.className = 'w-6 h-6 rank-group-chevron';
            chev.replaceWith(icon);
            safeCreateIcons();
        }
        const hint = btn.querySelector('.rank-sub-hint');
        if (hint) hint.textContent = hint.textContent.replace(nowHidden ? 'cerrar' : 'verlos', nowHidden ? 'verlos' : 'cerrar');
        const openZones = [...document.querySelectorAll('.rank-group-card')]
            .filter(c => !c.querySelector('.rank-group-body')?.classList.contains('hidden'))
            .map(c => c.dataset.zone).filter(Boolean);
        this._openRankGroups = openZones;
        // Si se pliega el grupo del subgrupo abierto, este se cierra.
        if (nowHidden && this._openRankSubgroup
            && card.querySelector(`.rank-sub-card[data-subgroup="${this._openRankSubgroup}"]`)) {
            this._openRankSubgroup = null;
        }
        this.persistNavState();
    }

    // RONDA 4.23: al tocar un subgrupo se despliega la lista de todos
    // los ejercicios que trabajan esa zona; tocarlo otra vez la cierra.
    // Solo un subgrupo abierto a la vez. Se repinta Rangos con el nuevo
    // estado (persistido) y se deja la tarjeta a la vista.
    toggleRankSubgroup(btn) {
        const card = btn.closest('.rank-sub-card');
        const sub = card?.dataset.subgroup;
        if (!sub) return;
        this._openRankSubgroup = this._openRankSubgroup === sub ? null : sub;
        if (this._openRankSubgroup) {
            const zone = RANK_SUBGROUPS.find(g => g.subs.includes(sub))?.zone;
            const openZones = new Set(Array.isArray(this._openRankGroups) ? this._openRankGroups : ['Piernas']);
            if (zone) openZones.add(zone);
            this._openRankGroups = [...openZones];
        }
        this.persistNavState();
        this.renderOlympicRanks();
        if (this._openRankSubgroup) {
            document.querySelector(`.rank-sub-card[data-subgroup="${sub}"]`)
                ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }

    // RONDA 4.20: gira el muñeco de rangos frente <-> espalda.
    flipRankBody() {
        const panel = document.getElementById('gym-rank-body');
        if (!panel) return;
        const figs = panel.querySelectorAll('.rank-body-fig');
        let shown = 'frente';
        figs.forEach(f => {
            f.classList.toggle('hidden');
            if (!f.classList.contains('hidden')) shown = f.dataset.view;
        });
        const cap = document.getElementById('rank-body-caption');
        if (cap) cap.textContent = shown === 'frente' ? 'Frente' : 'Espalda';
        const btn = panel.querySelector('.rank-body-flip');
        if (btn) btn.setAttribute('aria-label', shown === 'frente'
            ? 'Girar la figura para ver la espalda'
            : 'Girar la figura para ver el frente');
    }

    // ==========================================
    // TEMPORIZADOR DE DESCANSO
    // ==========================================
    // ==========================================
    // TEMPORIZADOR DE DESCANSO (RONDA 2: por hora de fin)
    // El resto se calcula como horaFin - ahora, asi que aunque el
    // navegador pause los intervalos en 2º plano o con la pantalla
    // apagada, al volver el tiempo que queda es el correcto.
    // Estado persistido en localStorage (REST_TIMER_KEY), nunca en Firestore.
    // ==========================================
    persistRestTimer() {
        // RONDA 4.6: ademas de la clave del usuario se escribe el ESPEJO
        // en la clave global sin sufijo (REST_TIMER_KEY), legible sin
        // usuario: es lo que lee la restauracion pre-auth al arrancar.
        // Al limpiar se borran usuario, :anon y global.
        try {
            if (!this.restEndTimestamp && !this.restPaused) {
                this.clearRestTimerKeys();
                return;
            }
            const raw = JSON.stringify({
                endTs: this.restEndTimestamp, total: this.restTotal,
                exercise: this.restExerciseName, paused: this.restPaused,
                pausedRemaining: this.restPausedRemaining,
                userId: this.currentUser?.uid || null
            });
            localStorage.setItem(this.restTimerKey(), raw);
            localStorage.setItem(REST_TIMER_KEY, raw);
        } catch (e) {}
    }
    // Borra las tres claves del descanso (usuario, :anon y global).
    clearRestTimerKeys() {
        try {
            localStorage.removeItem(this.restTimerKey());
            localStorage.removeItem(REST_TIMER_KEY + ':anon');
            localStorage.removeItem(REST_TIMER_KEY);
        } catch (e) {}
    }

    async requestWakeLock() {
        try {
            if ('wakeLock' in navigator && this.restEndTimestamp && !this.restPaused) {
                this._wakeLock = await navigator.wakeLock.request('screen');
            }
        } catch (e) { this._wakeLock = null; }
    }

    releaseWakeLock() {
        try { if (this._wakeLock) { this._wakeLock.release(); } } catch (e) {}
        this._wakeLock = null;
    }

    // RONDA 4.5: SOLO se llama tras iniciar sesión (desde
    // restoreNavState, con o sin borrador). Antes solo se llamaba en
    // initApp(), sin usuario: la clave era :anon y un descanso guardado
    // con :<uid> no se encontraba nunca, así que el descanso se perdía o
    // no contaba tras recargar. Busca en las tres claves (usuario, :anon,
    // global legada) y migra la encontrada a la del usuario.
    restoreRestTimer() {
        if (!this.currentUser) return;
        const uid = this.currentUser.uid;
        const keys = [this.restTimerKey(), REST_TIMER_KEY + ':anon', REST_TIMER_KEY];
        const candidates = keys.map(k => {
            let raw = null;
            try { raw = localStorage.getItem(k); } catch (e) {}
            return { key: k, raw };
        });
        const found = selectRestCandidate(candidates, uid, Date.now());
        if (!found) return;
        // Limpieza (RONDA 4.6): solo se borra el duplicado :anon; el
        // espejo global se CONSERVA como copia pre-auth de la proxima
        // recarga (persistRestTimer lo reescribe en cada cambio).
        candidates.forEach(c => {
            if (c.key === found.key) return;
            if (c.key === REST_TIMER_KEY + ':anon' && c.raw) { try { localStorage.removeItem(c.key); } catch (e) {} }
        });
        if (found.expired) {
            // RONDA 4.1 (bug 10): el descanso expiró con la app cerrada;
            // no se borra en silencio: se avisa al usuario.
            this.clearRestTimerKeys();
            this.showToast('Tu descanso terminó mientras la app estaba cerrada', 'info');
            return;
        }
        if (found.key !== this.restTimerKey()) {
            try {
                localStorage.setItem(this.restTimerKey(), JSON.stringify(found.rest));
                localStorage.setItem(REST_TIMER_KEY, JSON.stringify(found.rest));
                localStorage.removeItem(REST_TIMER_KEY + ':anon');
            } catch (e) {}
        }
        this.applyRestSnapshot(found.rest);
    }

    // ==========================================
    // RONDA 4.6: NOTIFICACION DE DESCANSO (movil)
    // ==========================================
    // Honestidad sobre los limites: Android limita la frecuencia con la
    // que una notificacion puede actualizarse y el service worker no
    // puede contar cada segundo de forma fiable (en 2º plano los
    // temporizadores se ralentizan). Por eso la notificacion se
    // actualiza cada segundo (tramos de REST_NOTIF_UPDATE_STEP_S = 1)
    // y solo el aviso de fin es lo fiable al segundo: la cuenta exacta
    // vive siempre en la barra de la app. En el ZIP abierto como
    // file:// no hay service worker: se usa la Notification directa.
    updateAppVersionLabel() {
        const el = document.getElementById('app-version-label');
        if (el) el.textContent = `Athletics Pro ${APP_VERSION}`;
    }
    updateRestNotifButton() {
        const state = document.getElementById('rest-notif-state');
        if (!state) return;
        if (!('Notification' in window)) { state.textContent = 'No disponible en este navegador.'; return; }
        if (Notification.permission === 'granted') state.textContent = 'Avisos activados: te avisaremos cuando termine el descanso.';
        else if (Notification.permission === 'denied') state.textContent = 'Avisos bloqueados en el navegador: actívalos en los ajustes del sitio para recibir el aviso de fin de descanso.';
        else state.textContent = 'Avisos sin activar: al iniciar tu primer descanso te preguntaremos si quieres el aviso de fin.';
    }
    // Pide el permiso con explicacion en la app (no a ciegas). Se llama
    // una sola vez: al iniciar el primer descanso, o al pulsar el boton
    // de Copia de seguridad. Devuelve true si quedo concedido.
    async requestRestNotificationPermission(fromUser = false) {
        if (!('Notification' in window)) return false;
        if (Notification.permission === 'granted') { this._restNotifEnabled = true; this.updateRestNotifButton(); return true; }
        if (Notification.permission === 'denied') { this._restNotifEnabled = false; this.updateRestNotifButton(); return false; }
        let asked = false;
        try { asked = localStorage.getItem(REST_NOTIF_ASKED_KEY) === '1'; } catch (e) {}
        if (asked && !fromUser) return false;
        const ok = await this.showConfirm({
            title: '¿Avisarte cuando termine el descanso?',
            message: 'Si lo activas, al iniciar un descanso verás una notificación con el tiempo que queda (se actualiza cada segundo) y otra cuando termine, aunque la app esté en segundo plano. La cuenta exacta seguirá en la barra de la app.',
            confirmText: 'Activar avisos',
            danger: false
        });
        try { localStorage.setItem(REST_NOTIF_ASKED_KEY, '1'); } catch (e) {}
        if (!ok) { this.updateRestNotifButton(); return false; }
        let perm = 'default';
        try { perm = await Notification.requestPermission(); } catch (e) { perm = Notification.permission || 'default'; }
        this._restNotifEnabled = perm === 'granted';
        this.updateRestNotifButton();
        this.updateRestNotifBarButton();
        // RONDA 4.12: si el permiso llega con un descanso ya en curso
        // (antes se pedia y la notificacion de arranque ya habia pasado
        // de largo sin permiso: no salia ninguna), se muestra ahora.
        if (this._restNotifEnabled && (this.restEndTimestamp || this.restPaused)) {
            this._restNotifLastBucket = null;
            this.showRestNotification(
                computeRestRemaining(this.restEndTimestamp, Date.now(), this.restPaused, this.restPausedRemaining),
                { force: true, paused: this.restPaused });
        }
        return this._restNotifEnabled;
    }
    // RONDA 4.12: boton «Aviso en el movil» en la propia barra de
    // descanso mientras el permiso no este concedido. Antes se
    // preguntaba una sola vez en la vida de la app: si Victor cerraba
    // el aviso o lo denegaba, no volvia a salir nunca y la
    // notificacion no aparecia sin que se supiera por que.
    updateRestNotifBarButton() {
        const btn = document.getElementById('btn-rest-notif');
        if (!btn) return;
        const granted = ('Notification' in window) && Notification.permission === 'granted';
        btn.classList.toggle('hidden', granted || !('Notification' in window));
        if (!granted && 'Notification' in window && Notification.permission === 'denied') {
            btn.innerHTML = 'Avisos bloqueados: actívalos en ajustes';
        }
    }
    // Pregunta por el permiso solo la primera vez que hay un descanso
    // (sin bloquear el inicio del descanso: se lanza y se sigue).
    ensureRestNotificationPermission() {
        if (!('Notification' in window) || Notification.permission !== 'default') {
            this._restNotifEnabled = Notification.permission === 'granted';
            return;
        }
        let asked = false;
        try { asked = localStorage.getItem(REST_NOTIF_ASKED_KEY) === '1'; } catch (e) {}
        if (asked) return;
        this.requestRestNotificationPermission(false);
    }
    // Muestra o actualiza la notificacion de descanso (cada segundo).
    // options: {force} (pausa/ajuste), {paused} (texto "En pausa"),
    // {final} (aviso de fin, con sonido/vibracion fuera de aqui).
    async showRestNotification(remainingSec, { force = false, paused = false, final = false } = {}) {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        const rem = Math.max(0, Math.round(remainingSec || 0));
        if (!final && !shouldUpdateRestNotif(this._restNotifLastBucket, rem, force)) return;
        this._restNotifLastBucket = restNotifBucket(rem);
        const title = final ? '¡Descanso terminado!' : (paused ? `Descanso en pausa: ${fmtMMSS(rem)}` : `Descanso: ${fmtMMSS(rem)} restantes`);
        const body = final ? `Siguiente serie de ${this.restExerciseName}` : `${this.restExerciseName} · la cuenta exacta está en la app`;
        const opts = {
            tag: REST_NOTIF_TAG, body, icon: './icon.svg', badge: './icon.svg',
            silent: !final, requireInteraction: !!final,
            // RONDA 4.12: el aviso final renotifica y vibra; la cuenta
            // intermedia sigue silenciosa para no pitar cada segundo.
            renotify: !!final, vibrate: final ? [200, 100, 200] : undefined,
            timestamp: Date.now()
        };
        try {
            if (navigator.serviceWorker) {
                // ready espera a que haya registro activo; con
                // getRegistration() a secas podia venir vacio en el
                // primer arranque y la notificacion no salia.
                const reg = await Promise.race([
                    navigator.serviceWorker.ready,
                    new Promise(r => setTimeout(() => r(null), 3000))
                ]);
                if (reg) { await reg.showNotification(title, opts); return; }
            }
        } catch (e) {}
        // Sin service worker (ZIP como file://): Notification directa.
        try {
            if (this._restNotifInstance) { try { this._restNotifInstance.close(); } catch (e) {} }
            this._restNotifInstance = new Notification(title, opts);
        } catch (e) {}
    }
    // Cierra la notificacion de descanso (al terminar, cancelar o
    // guardar el entreno): que no quede colgada.
    async closeRestNotification() {
        this._restNotifLastBucket = null;
        try {
            if (this._restNotifInstance) { try { this._restNotifInstance.close(); } catch (e) {} this._restNotifInstance = null; }
        } catch (e) {}
        try {
            if (navigator.serviceWorker) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg) {
                    const list = await reg.getNotifications({ tag: REST_NOTIF_TAG });
                    list.forEach(n => { try { n.close(); } catch (e) {} });
                }
                const ctrl = navigator.serviceWorker.controller;
                if (ctrl) ctrl.postMessage({ type: 'rest-clear', tag: REST_NOTIF_TAG });
            }
        } catch (e) {}
    }

    startRestTick() {
        if (this.restInterval) clearInterval(this.restInterval);
        this.restInterval = setInterval(() => {
            this.updateRestTimerUI();
            if (!this.restPaused && this.restEndTimestamp) {
                const rem = computeRestRemaining(this.restEndTimestamp, Date.now(), false, 0);
                if (rem <= 0) { this.finishRestTimer(); return; }
                // RONDA 4.6: la notificacion se actualiza solo al cambiar
                // de segundo (ver showRestNotification).
                this.showRestNotification(rem);
            }
        }, 250);
    }

    finishRestTimer() {
        if (this.restInterval) clearInterval(this.restInterval);
        this.restInterval = null;
        this.restEndTimestamp = null;
        this.restRemaining = 0;
        this.updateRestTimerUI();
        sfx.playTimerEnd();
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        this.showToast(`⏰ ¡Descanso terminado! Siguiente serie de ${this.restExerciseName}`);
        // RONDA 4.6: el aviso de fin usa el MISMO tag que la notificacion
        // de cuenta, asi que la reemplaza (no se cierra antes: el cierre
        // asincrono podria borrar el aviso final). Es lo fiable, no la
        // cuenta por segundos de la notificacion.
        this.showRestNotification(0, { final: true, force: true });
        this.clearRestTimerKeys();
        // RONDA 4.5: el descanso terminó; el borrador ya no debe guardar
        // su foto o al recargar intentaría restaurar un descanso acabado.
        this.clearDraftRest();
        this.releaseWakeLock();
        // RONDA 4.1 (bug 5): se guarda el id del timeout que oculta la
        // barra; si se inicia otro descanso antes, se cancela (antes el
        // descanso nuevo se autodestruia a los 2,5 s).
        if (this._restHideTimer) clearTimeout(this._restHideTimer);
        this._restHideTimer = setTimeout(() => { this._restHideTimer = null; this.stopRestTimer(); }, 2500);
    }

    startRestTimer(seconds, exerciseName = 'Descanso', nextLabel = '') {
        const sec = parseInt(seconds) || 90;
        if (this.restInterval) clearInterval(this.restInterval);
        if (this._restHideTimer) { clearTimeout(this._restHideTimer); this._restHideTimer = null; }

        this.restTotal = sec;
        this.restExerciseName = exerciseName || 'Descanso';
        this._restNextLabel = nextLabel || '';
        this.restPaused = false;
        this.restPausedRemaining = 0;
        // Hora de fin, no contador: esto es lo que sobrevive al 2º plano.
        this.restEndTimestamp = Date.now() + sec * 1000;
        this.restRemaining = sec;

        const bar = document.getElementById('rest-timer-bar');
        const exLabel = document.getElementById('rest-timer-exercise');
        if (bar) bar.classList.remove('hidden');
        if (exLabel) exLabel.textContent = this.restExerciseName;

        this.updateRestTimerUI();
        this.persistRestTimer();
        // RONDA 4.5: el borrador guarda la foto del descanso en este
        // mismo instante; si solo se persistiera la clave del descanso,
        // un borrador guardado antes traería rest:null y al recargar el
        // descanso no se restauraría.
        this.saveDraftNow();
        this.syncDraftRest();
        this.startRestTick();
        this.requestWakeLock();
        // RONDA 4.6: al iniciar el primer descanso se ofrece el aviso
        // (una sola vez, con explicacion); la notificacion arranca con
        // el tiempo total si el permiso ya estaba concedido.
        this._restNotifLastBucket = null;
        this.ensureRestNotificationPermission();
        this.updateRestNotifBarButton();
        this.showRestNotification(sec, { force: true });
    }

    updateRestTimerUI() {
        const display = document.getElementById('rest-timer-display');
        const progress = document.getElementById('rest-timer-progress');
        const pauseBtn = document.getElementById('btn-rest-pause');
        if (!display || !progress) return;

        // Recalcula siempre desde la hora de fin (o lo guardado al pausar).
        this.restRemaining = computeRestRemaining(this.restEndTimestamp, Date.now(), this.restPaused, this.restPausedRemaining);
        const safeRem = Math.max(0, this.restRemaining);
        display.textContent = fmtMMSS(safeRem);

        const pct = this.restTotal > 0 ? Math.max(0, Math.min(100, (safeRem / this.restTotal) * 100)) : 0;
        progress.style.width = `${pct}%`;

        // RONDA 4.1 (P1-11): colores por variables CSS, no clases
        // text-red-400 / text-emerald-400 literales.
        if (safeRem <= 10 && safeRem > 0) {
            display.className = 'rest-display rest-display-danger text-3xl font-black tabular-nums leading-none mt-0.5 animate-pulse';
            progress.style.background = 'var(--danger)';
        } else if (safeRem === 0) {
            display.textContent = '¡LISTO!';
            display.className = 'rest-display rest-display-ok text-2xl font-black leading-none mt-0.5';
            progress.style.background = 'var(--accent)';
        } else {
            display.className = 'rest-display rest-display-normal text-3xl font-black tabular-nums leading-none mt-0.5';
            progress.style.background = 'var(--volt)';
        }
        // RONDA 4.1 (P0-1): con la barra visible el main gana espacio
        // abajo para que no tape el boton final del formulario.
        const barEl = document.getElementById('rest-timer-bar');
        if (barEl) document.body.classList.toggle('tiene-descanso', !barEl.classList.contains('hidden'));

        if (pauseBtn) {
            pauseBtn.innerHTML = `<i data-lucide="${this.restPaused ? 'play' : 'pause'}" class="w-4 h-4"></i><span class="rest-pause-label">${this.restPaused ? 'Reanudar' : 'Pausar'}</span>`;
            safeCreateIcons();
        }
        // RONDA 4.33: textos del overlay (de cuanto es el descanso y
        // que serie viene despues). Fuera del entreno van ocultos.
        const totalLbl = document.getElementById('rest-total-label');
        if (totalLbl) totalLbl.textContent = this.restTotal > 0 ? `de ${fmtMMSS(this.restTotal)}` : '';
        const nextLbl = document.getElementById('rest-next-label');
        if (nextLbl) nextLbl.textContent = this._restNextLabel || '';
    }

    adjustRestTimer(delta) {
        // Ajustar mueve la hora de fin (o lo guardado en pausa), no un contador.
        if (this.restPaused) {
            this.restPausedRemaining = Math.max(5, this.restPausedRemaining + delta);
            if (this.restPausedRemaining > this.restTotal) this.restTotal = this.restPausedRemaining;
        } else if (this.restEndTimestamp) {
            const now = Date.now();
            let newEnd = this.restEndTimestamp + delta * 1000;
            if (newEnd - now < 5000) newEnd = now + 5000;
            this.restEndTimestamp = newEnd;
            const rem = computeRestRemaining(this.restEndTimestamp, now, false, 0);
            if (rem > this.restTotal) this.restTotal = rem;
        } else {
            return;
        }
        this.persistRestTimer();
        this.updateRestTimerUI();
        // RONDA 4.5: al ajustar (+15 s) también se actualiza la foto del
        // descanso en el borrador, no solo su clave propia.
        this.saveDraftNow();
        this.syncDraftRest();
        // RONDA 4.6: el ajuste se refleja en la notificacion de inmediato.
        this.showRestNotification(computeRestRemaining(this.restEndTimestamp, Date.now(), this.restPaused, this.restPausedRemaining), { force: true });
    }

    toggleRestTimer() {
        if (!this.restEndTimestamp && !this.restPaused) return;
        if (this.restPaused) {
            // Reanudar: nueva hora de fin con lo que quedaba al pausar.
            this.restEndTimestamp = Date.now() + this.restPausedRemaining * 1000;
            this.restPaused = false;
            this.restPausedRemaining = 0;
            this.startRestTick();
            this.requestWakeLock();
        } else {
            // Pausar: guarda lo que queda y para el tick (la hora de fin ya no vale).
            this.restPausedRemaining = computeRestRemaining(this.restEndTimestamp, Date.now(), false, 0);
            this.restPaused = true;
            this.restEndTimestamp = null;
            if (this.restInterval) clearInterval(this.restInterval);
            this.restInterval = null;
            this.releaseWakeLock();
        }
        this.persistRestTimer();
        this.updateRestTimerUI();
        // RONDA 4.5: al pausar o reanudar también se actualiza la foto
        // del descanso en el borrador, no solo su clave propia.
        this.saveDraftNow();
        this.syncDraftRest();
        // RONDA 4.6: en pausa la notificacion dice "En pausa" con lo que
        // quedaba; al reanudar vuelve la cuenta (forzada, no espera al
        // siguiente tramo de 5 s).
        if (this.restPaused) this.showRestNotification(this.restPausedRemaining, { force: true, paused: true });
        else { this._restNotifLastBucket = null; this.showRestNotification(this.restRemaining, { force: true }); }
    }

    stopRestTimer() {
        if (this.restInterval) clearInterval(this.restInterval);
        this.restInterval = null;
        if (this._restHideTimer) { clearTimeout(this._restHideTimer); this._restHideTimer = null; }
        this.restEndTimestamp = null;
        this.restPaused = false;
        this.restPausedRemaining = 0;
        this.releaseWakeLock();
        this.clearRestTimerKeys();
        // RONDA 4.6: descanso cancelado a mano: la notificacion se cierra
        // para que no quede colgada con un tiempo que ya no existe.
        this.closeRestNotification();
        // RONDA 4.5: el descanso se canceló a mano; si el borrador
        // conservara su foto, al recargar resucitaría un descanso que el
        // usuario ya descartó.
        this.clearDraftRest();
        document.getElementById('rest-timer-bar')?.classList.add('hidden');
        document.body.classList.remove('tiene-descanso');
    }

    // ==========================================
    // GESTIÓN DE SESIÓN DE GIMNASIO EN VIVO
    // ==========================================
    getPreviousSetsForExercise(ejName) {
        if (!this.data.gym || this.data.gym.length === 0) return [];
        for (const sesion of this.data.gym) {
            const found = sesion.ejercicios?.find(e => e.ejercicio === ejName);
            if (found && found.series && found.series.length > 0) {
                return found.series;
            }
        }
        return [];
    }

    resetGymFormToDefault() {
        const container = document.getElementById('gym-ejercicios-container');
        if (!container) return;
        container.innerHTML = '';
        this.agregarEjercicioGym();
        this.updateLiveGymStats();
    }

    // ==========================================
    // RONDA 2: helpers de gimnasio (selector, tiempo, rangos)
    // ==========================================
    cardExerciseType(card) { return card?.dataset?.exType || 'peso'; }

    isTimeExerciseName(name) {
        return ['Plancha', 'Plancha Lateral', 'Hollow Hold'].includes(name);
    }

    // Barra de progreso al siguiente rango (Symmetry): usa el rango ya
    // calculado por calculateExerciseRank(); aqui solo se muestra.
    rankProgressHTML(rank, best1RM) {
        if (!rank || rank.index < 0) {
            return `<div class="flex items-center justify-between gap-2 text-[11px]"><span class="text-zinc-400">Sin rango aún</span><span class="font-bold text-zinc-300">Próximo objetivo: ${rank?.nextTargetKg || 0} kg de 1RM</span></div><div class="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1.5"><div class="h-full bg-zinc-600 rounded-full" style="width: 4%"></div></div>`;
        }
        if (rank.index >= RANK_TIERS.length - 1) {
            return `<div class="flex items-center justify-between gap-2 text-[11px]"><span class="font-black" style="color: ${rank.color}">${rank.name} · ¡Rango máximo!</span><span class="font-bold text-zinc-300">1RM ${best1RM} kg</span></div><div class="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1.5"><div class="h-full rounded-full" style="width: 100%; background: ${rank.color}"></div></div>`;
        }
        const next = RANK_TIERS[rank.index + 1];
        const falta = Math.max(0, Math.round((rank.nextTargetKg || 0) - (best1RM || 0)));
        return `<div class="flex items-center justify-between gap-2 text-[11px]"><span class="font-bold" style="color: ${rank.color}">${rank.name} · ${rank.progress}% a ${next.name}</span><span class="font-bold text-zinc-300">Faltan ${falta} kg de 1RM</span></div><div class="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden mt-1.5"><div class="h-full rounded-full transition-all" style="width: ${rank.progress}%; background: ${rank.color}"></div></div>`;
    }

    updateCardRank(card, effective1RM = null) {
        if (!card) return;
        const pill = card.querySelector('.gym-ex-rank-pill');
        const prog = card.querySelector('.gym-rank-progress');
        const ejName = card.querySelector('.gym-ej-nombre')?.value;
        if (!ejName) return;
        const gem = card.querySelector('.wo-gem');
        if (this.cardExerciseType(card) === 'tiempo') {
            if (gem) gem.style.background = 'var(--surface-2)';
            if (pill) { pill.textContent = 'Tiempo · sin rango'; pill.style.background = 'rgba(39,39,42,0.5)'; pill.style.color = '#a1a1aa'; pill.style.borderColor = '#3f3f46'; }
            if (prog) prog.innerHTML = `<div class="text-[11px] text-zinc-400">Ejercicio de tiempo: no usa 1RM ni rangos. Cronometra cada serie.</div>`;
            return;
        }
        const best1RM = effective1RM != null ? effective1RM : this.getBest1RMForExercise(ejName);
        const rank = this.calculateExerciseRank(ejName, best1RM, this.data.bodyWeight);
        if (gem) gem.style.background = `linear-gradient(135deg, ${rank.color}, var(--accent))`;
        if (pill) {
            pill.className = `gym-ex-rank-pill text-[10px] font-black px-2.5 py-1 rounded-md uppercase ${rank.isOlympic ? 'rank-olympic-pill' : ''}`;
            pill.style.background = rank.bg; pill.style.color = rank.color; pill.style.borderColor = rank.border;
            pill.textContent = `${rank.name} ${best1RM > 0 ? `· 1RM ${best1RM}kg` : ''}`;
        }
        if (prog) prog.innerHTML = this.rankProgressHTML(rank, best1RM);
    }

    // Buscador del selector de ejercicio: solo reescribe el <select>,
    // el input conserva el foco.
    onGymExerciseSearch(inputEl) {
        const card = inputEl.closest('.gym-ex-card');
        const sel = card?.querySelector('.gym-ej-nombre');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, prev, inputEl.value, this._customGroups);
        if (!this.data.ejerciciosCatalogo.includes(sel.value) || !filterExercises(this.data.ejerciciosCatalogo, inputEl.value).includes(prev)) {
            // Si el ejercicio elegido ya no esta en el filtro, queda el primero.
            if (sel.options.length) sel.value = sel.options[0].value;
        }
        if (sel.value !== prev) this.onGymExerciseChange(sel);
        else {
            const label = card?.querySelector('.gym-ej-picker-label');
            if (label) label.textContent = sel.value;
        }
    }

    onTestExerciseSearch(query) {
        const sel = document.getElementById('test-gym-ejercicio');
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, prev, query, this._customGroups);
        if (sel.options.length && !filterExercises(this.data.ejerciciosCatalogo, query).includes(prev)) sel.value = sel.options[0].value;
    }

    async setCardExerciseType(card, type) {
        if (!card || this.cardExerciseType(card) === type) return;
        // Cambiar de tipo vacia las series: avisar si ya hay datos tecleados.
        const hasData = Array.from(card.querySelectorAll('.serie-row')).some(row => {
            const kg = row.querySelector('.serie-kg');
            const reps = row.querySelector('.serie-reps');
            return (kg && kg.value) || (reps && reps.value) || this.getRowTimeSec(row) > 0;
        });
        if (hasData) {
            const ok = await this.showConfirm({ title: '¿Cambiar el tipo de ejercicio?', message: 'Cambiar a ' + (type === 'tiempo' ? 'Tiempo' : 'Peso') + ' vaciará las series de este ejercicio.', confirmText: 'Cambiar y vaciar', danger: true });
            if (!ok) return;
        }
        const count = card.querySelectorAll('.serie-row').length || 1;
        card.dataset.exType = type;
        const list = card.querySelector('.gym-series-list');
        const header = card.querySelector('.gym-series-header');
        if (header) {
            header.innerHTML = type === 'tiempo'
                ? `<div class="col-span-1 text-center">Set</div><div class="col-span-3 text-center">Anterior</div><div class="col-span-4 text-center">Tiempo</div><div class="col-span-4 text-right pr-1">Hecho</div>`
                : `<div class="col-span-1 text-center">Set</div><div class="col-span-3 text-center">Anterior</div><div class="col-span-3 text-center">Kilos</div><div class="col-span-2 text-center">Reps</div><div class="col-span-3 text-right pr-1">Hecho / Timer</div>`;
        }
        card.querySelectorAll('.gym-type-btn').forEach(b => {
            b.classList.toggle('wo-seg-on', b.dataset.extype === type);
        });
        if (list) {
            list.innerHTML = Array.from({ length: count }, (_, i) =>
                this.buildSerieRowHTML(i + 1, '', '', '--', '', '', type, 0, false, 'normal')).join('');
        }
        this.updateCardRank(card);
        safeCreateIcons();
        this.updateLiveGymStats();
        this.scheduleDraftSave();
    }

    // --- Cronometro de una serie de tiempo (hora de inicio + acumulado) ---
    getRowTimeSec(row) {
        if (!row) return 0;
        const base = parseFloat(row.dataset.timeSec || 0) || 0;
        if (row.dataset.timeRunning === 'true' && row.dataset.timeStart) {
            return base + (Date.now() - parseFloat(row.dataset.timeStart)) / 1000;
        }
        return base;
    }

    setRowTimeSec(row, sec) {
        if (!row) return;
        row.dataset.timeSec = Math.max(0, Math.round(sec || 0));
        if (row.dataset.timeRunning === 'true') row.dataset.timeStart = String(Date.now());
        const disp = row.querySelector('.serie-time-display');
        if (disp) disp.textContent = fmtMMSS(row.dataset.timeSec);
    }

    startSetTimerTick() {
        if (this._setTimerInterval) return;
        this._setTimerInterval = setInterval(() => {
            let anyRunning = false;
            document.querySelectorAll('.serie-row[data-time-running="true"]').forEach(row => {
                anyRunning = true;
                const disp = row.querySelector('.serie-time-display');
                if (disp) disp.textContent = fmtMMSS(this.getRowTimeSec(row));
            });
            if (!anyRunning) { clearInterval(this._setTimerInterval); this._setTimerInterval = null; }
        }, 250);
    }

    toggleSetTimer(btn) {
        const row = btn.closest('.serie-row');
        if (!row) return;
        if (row.dataset.timeRunning === 'true') {
            row.dataset.timeSec = Math.max(0, Math.round(this.getRowTimeSec(row)));
            row.dataset.timeRunning = 'false';
            row.dataset.timeStart = '0';
            btn.innerHTML = `<i data-lucide="play" class="w-4 h-4"></i>`;
            btn.classList.remove('bg-amber-500', 'text-black');
            btn.classList.add('bg-zinc-800', 'text-amber-400');
        } else {
            row.dataset.timeRunning = 'true';
            row.dataset.timeStart = String(Date.now());
            btn.innerHTML = `<i data-lucide="pause" class="w-4 h-4"></i>`;
            btn.classList.add('bg-amber-500', 'text-black');
            btn.classList.remove('bg-zinc-800', 'text-amber-400');
            this.startSetTimerTick();
        }
        safeCreateIcons();
        this.scheduleDraftSave();
    }

    applyPreviousTime(btn, sec) {
        const row = btn.closest('.serie-row');
        if (!row || !sec) return;
        this.setRowTimeSec(row, parseFloat(sec) || 0);
        this.updateLiveGymStats();
        this.scheduleDraftSave();
    }

    agregarEjercicioGym(presetExercise = null, presetSeries = null, presetRest = null, presetType = null) {
        const container = document.getElementById('gym-ejercicios-container');
        if (!container) return;

        // RONDA 4.1 (bug 3): si las series mezclan peso y tiempo, se crean
        // DOS tarjetas (una por tipo) en vez de perder series en silencio.
        if (presetSeries && presetSeries.length > 1) {
            const { peso, tiempo, mixed } = splitMixedSeries(presetSeries);
            if (mixed) {
                this.showToast('Ese ejercicio mezclaba series de peso y de tiempo: se han separado en dos tarjetas.', 'info');
                if (peso.length) this.agregarEjercicioGym(presetExercise, peso, presetRest, 'peso');
                if (tiempo.length) this.agregarEjercicioGym(presetExercise, tiempo, presetRest, 'tiempo');
                return;
            }
        }

        const defaultRest = presetRest || document.getElementById('gym-default-rest')?.value || '90';
        const selectedEj = presetExercise && this.data.ejerciciosCatalogo.includes(presetExercise)
            ? presetExercise
            : (presetExercise || this.data.ejerciciosCatalogo[0] || 'Sentadilla Profunda');

        if (!this.data.ejerciciosCatalogo.includes(selectedEj)) {
            this.data.ejerciciosCatalogo.push(selectedEj);
        }

        // Tipo: explicito, o por las series que trae, o plancha y similares.
        const mode = presetType
            || ((presetSeries || []).some(x => isTimeSeries(x)) ? 'tiempo' : null)
            || (this.isTimeExerciseName(selectedEj) ? 'tiempo' : 'peso');

        const optionsHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, selectedEj, '', this._customGroups);
        const prevSeries = this.getPreviousSetsForExercise(selectedEj);

        const seriesToRender = presetSeries && presetSeries.length > 0
            ? presetSeries
            : (prevSeries.length > 0
                ? prevSeries.map(() => mode === 'tiempo' ? { tiempoSeg: 0 } : { kg: '', reps: '' })
                : (mode === 'tiempo' ? [{ tiempoSeg: 0 }] : [{ kg: '', reps: '' }]));

        const rowsHTML = seriesToRender.map((sv, idx) => {
            const prev = prevSeries[idx];
            if (mode === 'tiempo') {
                const prevLabel = prev && isTimeSeries(prev) ? fmtMMSS(prev.tiempoSeg) : '--';
                return this.buildSerieRowHTML(idx + 1, '', '', prevLabel, '', prev && prev.tiempoSeg ? String(prev.tiempoSeg) : '', 'tiempo', sv.tiempoSeg || 0, sv.done === true, sv.type || 'normal');
            }
            const prevLabel = prev ? `${prev.kg} × ${prev.reps}` : '--';
            const prevKg = prev ? prev.kg : '';
            const prevReps = prev ? prev.reps : '';
            return this.buildSerieRowHTML(idx + 1, sv.kg, sv.reps, prevLabel, prevKg, prevReps, 'peso', 0, sv.done === true, sv.type || 'normal');
        }).join('');

        const headerHTML = mode === 'tiempo'
            ? `<div class="col-span-1 text-center">Set</div><div class="col-span-3 text-center">Anterior</div><div class="col-span-4 text-center">Tiempo</div><div class="col-span-4 text-right pr-1">Hecho</div>`
            : `<div class="col-span-1 text-center">Set</div><div class="col-span-3 text-center">Anterior</div><div class="col-span-3 text-center">Kilos</div><div class="col-span-2 text-center">Reps</div><div class="col-span-3 text-right pr-1">Hecho / Timer</div>`;

        const div = document.createElement('div');
        div.className = "gym-ex-card space-y-3";
        div.dataset.exType = mode;

        // RONDA 4.33: cabecera tipo Symmetry (grupo, nombre grande,
        // rango/gema, menu ••• con buscador/cambiar/quitar, Tecnica +
        // Peso/Tiempo, descanso). Las clases que usa la logica
        // (gym-ej-nombre, gym-ej-search, gym-ex-rest, gym-type-btn...)
        // son las mismas de antes.
        div.innerHTML = `
            <div class="wo-card-head">
                <div class="wo-gem" aria-hidden="true"><i data-lucide="dumbbell" class="w-5 h-5"></i></div>
                <div class="wo-card-title">
                    <span class="wo-group-pill">${escapeHtml(this.exerciseGroupLabel(selectedEj))}</span>
                    <button type="button" onclick="app.openExercisePicker(this.closest('.gym-ex-card'))" class="gym-ej-picker-btn wo-ex-name" aria-label="Elegir ejercicio">
                        <span class="gym-ej-picker-label">${escapeHtml(selectedEj)}</span>
                    </button>
                    <span class="gym-ex-rank-pill text-[10px] font-black px-2.5 py-1 rounded-md uppercase"></span>
                </div>
                <button type="button" onclick="app.toggleWoMenu(this)" class="wo-icon-btn wo-menu-btn" aria-label="Cambiar o quitar ejercicio" aria-expanded="false">•••</button>
            </div>
            <div class="wo-menu hidden">
                <input type="search" class="gym-ej-search w-full px-3 py-2.5 text-sm" placeholder="Buscar ejercicio…" aria-label="Buscar ejercicio" oninput="app.onGymExerciseSearch(this)">
                <select onchange="app.onGymExerciseChange(this)" class="gym-ej-nombre hidden" aria-hidden="true" tabindex="-1">
                    ${optionsHTML}
                </select>
                <div class="wo-menu-actions">
                    <button type="button" onclick="app.openExercisePicker(this.closest('.gym-ex-card'))" class="wo-btn-ghost wo-grow">Cambiar ejercicio</button>
                    <button type="button" onclick="app.removeExerciseCard(this)" class="wo-btn-danger wo-grow">
                        <i data-lucide="trash-2" class="w-4 h-4"></i> Quitar ejercicio
                    </button>
                </div>
            </div>

            <div class="gym-rank-progress"></div>

            <div class="wo-controls">
                <button type="button" onclick="app.toggleTechnique(this.closest('.gym-ex-card'))" class="gym-technique-btn wo-technique-btn hidden" aria-expanded="false">
                    <i data-lucide="play" class="w-4 h-4"></i> Técnica
                </button>
                <div class="wo-seg" role="group" aria-label="Tipo de ejercicio">
                    <button type="button" data-extype="peso" onclick="app.setCardExerciseType(this.closest('.gym-ex-card'), 'peso')" class="gym-type-btn ${mode === 'peso' ? 'wo-seg-on' : ''}">Peso</button>
                    <button type="button" data-extype="tiempo" onclick="app.setCardExerciseType(this.closest('.gym-ex-card'), 'tiempo')" class="gym-type-btn ${mode === 'tiempo' ? 'wo-seg-on' : ''}">Tiempo</button>
                </div>
            </div>
            <div class="wo-rest-row">
                <span class="wo-rest-lbl"><strong>Descanso tras serie</strong><span>Aviso en el móvil cada 1 s</span></span>
                <select class="gym-ex-rest wo-rest-select" aria-label="Descanso tras cada serie">
                    <option value="45" ${defaultRest == '45' ? 'selected' : ''}>45 s</option>
                    <option value="60" ${defaultRest == '60' ? 'selected' : ''}>60 s</option>
                    <option value="90" ${defaultRest == '90' ? 'selected' : ''}>90 s</option>
                    <option value="120" ${defaultRest == '120' ? 'selected' : ''}>120 s</option>
                    <option value="150" ${defaultRest == '150' ? 'selected' : ''}>150 s</option>
                    <option value="180" ${defaultRest == '180' ? 'selected' : ''}>180 s</option>
                    <option value="240" ${defaultRest == '240' ? 'selected' : ''}>240 s</option>
                </select>
            </div>
            <div class="gym-technique hidden" aria-live="polite"></div>

            <div class="wo-series">
                <div class="wo-series-head">
                    <h3>Series</h3>
                    <span>Toca el nº: W / F</span>
                </div>
                <div class="gym-series-header grid grid-cols-12 gap-2 text-[10px] uppercase font-bold text-zinc-500 px-2 mb-1.5">
                    ${headerHTML}
                </div>
                <div class="gym-series-list space-y-2">
                    ${rowsHTML}
                </div>
                <button type="button" onclick="app.agregarSerieGym(this)" class="wo-add-serie">
                    + Añadir serie
                </button>
            </div>
        `;
        container.appendChild(div);
        this.renderTechnique(div);
        safeCreateIcons();
        this.recomputePRBadges(div);
        this.updateCardRank(div);
        this.updateLiveGymStats();
        this.scheduleDraftSave();
    }

    buildSerieRowHTML(num, kg = '', reps = '', prevLabel = '--', prevKg = '', prevReps = '', mode = 'peso', tiempoSeg = 0, done = false, setType = 'normal') {
        const numLabel = setType === 'warmup' ? 'W' : (setType === 'failure' ? 'F' : String(num));
        // RONDA 4.1 (P0-5): W en voltio con texto tinta, F en --danger
        // con fondo suave (antes azul/rojo literales de Tailwind).
        const numClass = setType === 'warmup'
            ? 'serie-num serie-num-w w-6 h-6 rounded text-xs font-black transition'
            : (setType === 'failure'
                ? 'serie-num serie-num-f w-6 h-6 rounded text-xs font-black transition'
                : 'serie-num w-6 h-6 rounded text-xs font-black text-zinc-300 bg-zinc-800/80 hover:bg-zinc-700 transition');
        const doneClass = done ? ' serie-completed' : '';
        const checkClass = done
            ? 'btn-icono btn-serie-check w-9 h-8 rounded-lg bg-emerald-500 text-black font-black flex items-center justify-center transition shadow-md shadow-emerald-500/20'
            : 'btn-icono btn-serie-check w-9 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 border border-zinc-700 flex items-center justify-center transition';
        if (mode === 'tiempo') {
            const sec = Math.max(0, Math.round(tiempoSeg || 0));
            return `
            <div class="grid grid-cols-12 gap-2 items-center serie-row p-1.5 rounded-lg transition-colors${doneClass}" data-done="${done ? 'true' : 'false'}" data-settype="${setType}" data-setnum="${num}" data-time-sec="${sec}" data-time-start="0" data-time-running="false">
                <div class="col-span-1 text-center">
                    <button type="button" onclick="app.cycleSetType(this)" class="${numClass}" title="Tocar para cambiar: Efectiva / Calentamiento (W) / Fallo (F)">${numLabel}</button>
                </div>
                <div class="col-span-3 text-center">
                    <button type="button" onclick="app.applyPreviousTime(this, '${prevReps}')" class="text-[11px] font-semibold text-zinc-400 hover:text-amber-400 bg-zinc-900/90 px-2 py-1 rounded border border-zinc-800 w-full truncate transition" title="Tocar para copiar el tiempo anterior">
                        ${prevLabel}
                    </button>
                </div>
                <div class="col-span-4 flex items-center justify-center gap-2">
                    <span class="serie-time-display text-lg font-black text-white tabular-nums">${fmtMMSS(sec)}</span>
                    <button type="button" onclick="app.toggleSetTimer(this)" class="btn-icono btn-set-timer w-9 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-amber-400 border border-zinc-700 flex items-center justify-center transition" title="Iniciar / pausar cronómetro">
                        <i data-lucide="play" class="w-4 h-4"></i>
                    </button>
                </div>
                <div class="col-span-4 flex items-center justify-end gap-1">
                    <button type="button" onclick="app.toggleSerieComplete(this)" class="${checkClass}" title="Marcar serie hecha e iniciar descanso">
                        <i data-lucide="check" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="app.removeSerieRow(this)" class="btn-icono text-xs text-zinc-600 hover:text-red-400 px-1" aria-label="Quitar serie">✕</button>
                </div>
            </div>
        `;
        }
        return `
            <div class="grid grid-cols-12 gap-2 items-center serie-row p-1.5 rounded-lg transition-colors${doneClass}" data-done="${done ? 'true' : 'false'}" data-settype="${setType}" data-setnum="${num}" data-time-sec="0" data-time-start="0" data-time-running="false">
                <div class="col-span-1 text-center">
                    <button type="button" onclick="app.cycleSetType(this)" class="${numClass}" title="Tocar para cambiar: Efectiva / Calentamiento (W) / Fallo (F)">${numLabel}</button>
                </div>
                <div class="col-span-3 text-center">
                    <button type="button" onclick="app.applyPreviousSet(this, '${prevKg}', '${prevReps}')" class="text-[11px] font-semibold text-zinc-400 hover:text-amber-400 bg-zinc-900/90 px-2 py-1 rounded border border-zinc-800 w-full truncate transition" title="Tocar para copiar marca anterior">
                        ${prevLabel}
                    </button>
                </div>
                <div class="col-span-3">
                    <input type="number" step="0.5" value="${kg}" placeholder="${prevKg || 'kg'}" oninput="app.onSerieInputChange(this)" class="serie-kg w-full px-2 py-1.5 text-sm font-bold text-center border border-zinc-700 rounded bg-[#0b0b0c] text-white">
                </div>
                <div class="col-span-2">
                    <input type="number" value="${reps}" placeholder="${prevReps || 'reps'}" oninput="app.onSerieInputChange(this)" class="serie-reps w-full px-2 py-1.5 text-sm font-bold text-center border border-zinc-700 rounded bg-[#0b0b0c] text-white">
                </div>
                <div class="col-span-3 flex items-center justify-end gap-1">
                    <span class="serie-pr-badge hidden text-[9px] font-black bg-amber-500 text-black px-1.5 py-0.5 rounded">PR</span>
                    <button type="button" onclick="app.toggleSerieComplete(this)" class="${checkClass}" title="Marcar serie hecha e iniciar descanso">
                        <i data-lucide="check" class="w-4 h-4"></i>
                    </button>
                    <button type="button" onclick="app.removeSerieRow(this)" class="btn-icono text-xs text-zinc-600 hover:text-red-400 px-1" aria-label="Quitar serie">✕</button>
                </div>
            </div>
        `;
    }

    cycleSetType(btn) {
        const row = btn.closest('.serie-row');
        const current = row.dataset.settype || 'normal';
        const num = row.dataset.setnum || '1';

        if (current === 'normal') {
            row.dataset.settype = 'warmup';
            btn.textContent = 'W';
            btn.className = 'serie-num serie-num-w w-6 h-6 rounded text-xs font-black transition';
        } else if (current === 'warmup') {
            row.dataset.settype = 'failure';
            btn.textContent = 'F';
            btn.className = 'serie-num serie-num-f w-6 h-6 rounded text-xs font-black transition';
        } else {
            row.dataset.settype = 'normal';
            btn.textContent = num;
            btn.className = 'serie-num w-6 h-6 rounded text-xs font-black text-zinc-300 bg-zinc-800/80 hover:bg-zinc-700 transition';
        }
        const kgInput = row.querySelector('.serie-kg');
        if (kgInput) this.onSerieInputChange(kgInput);
        else { this.updateLiveGymStats(); this.scheduleDraftSave(); }
    }


    // RONDA 4.13: panel de tecnica animada (prototipo sentadilla).
    renderTechnique(card) {
        if (!card) return;
        const btn = card.querySelector('.gym-technique-btn');
        const panel = card.querySelector('.gym-technique');
        if (!btn || !panel) return;
        // En Entrenar el nombre sale del selector; en Rangos (4.17)
        // la tarjeta lo lleva en data-exercise.
        const name = card.querySelector('.gym-ej-nombre')?.value || card.dataset.exercise || '';
        const key = techniquePatternForExercise(name);
        if (!key) { btn.classList.add('hidden'); panel.classList.add('hidden'); panel.innerHTML=''; return; }
        const pat = TECHNIQUE_PATTERNS[key];
        btn.classList.remove('hidden');
        panel.dataset.pattern = key;
        panel.innerHTML = `
            <div class="gym-technique-fig" style="aspect-ratio:${pat.ratio}${pat.width ? `;width:min(${pat.width},100%)` : ''}" role="img" aria-label="Animación de técnica: ${pat.title}">
                <span class="gym-technique-loading">Cargando técnica…</span>
            </div>
            <div class="gym-technique-text">
                <p class="gym-technique-title">Cómo se hace: ${pat.title}</p>
                <ul>${pat.cues.map(c=>`<li>${c}</li>`).join('')}</ul>
            </div>`;
        if (!panel.classList.contains('hidden')) this.startTechniqueAnim(card);
        safeCreateIcons();
    }
    toggleTechnique(card) {
        const panel = card?.querySelector('.gym-technique');
        const btn = card?.querySelector('.gym-technique-btn');
        if (!panel) return;
        const open = panel.classList.toggle('hidden') === false;
        if (btn) btn.setAttribute('aria-expanded', String(open));
        if (open) this.startTechniqueAnim(card); else this.stopTechniqueAnim(card);
    }
    stopTechniqueAnim(card) {
        const video = card?.querySelector('.gym-technique-video');
        if (video) video.pause();
    }
    async startTechniqueAnim(card) {
        const panel = card.querySelector('.gym-technique');
        const fig = card.querySelector('.gym-technique-fig');
        if (!panel || !fig) return;
        const pat = TECHNIQUE_PATTERNS[panel.dataset.pattern];
        if (!pat) return;
        try { await loadTechniqueAsset(pat); } catch (e) {
            fig.innerHTML = '<span class="gym-technique-loading">No se pudo cargar la animación.</span>';
            return;
        }
        if (!document.body.contains(card) || panel.classList.contains('hidden')) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!fig.querySelector('.gym-technique-video')) {
            fig.innerHTML = `<video class="gym-technique-video" src="${window[pat.videoVar]}" poster="${window[pat.posterVar]}" ${reduced ? '' : 'autoplay'} muted loop playsinline preload="auto" aria-hidden="true"></video>`;
        }
        const video = fig.querySelector('.gym-technique-video');
        if (reduced) { video.pause(); video.removeAttribute('autoplay'); }
        else { const pr = video.play(); if (pr && pr.catch) pr.catch(() => {}); }
    }

    onGymExerciseChange(selectEl) {
        const card = selectEl.closest('.gym-ex-card');
        const ejName = selectEl.value;
        // RONDA 4.1 (picker): el boton visible muestra el ejercicio elegido.
        const label = card?.querySelector('.gym-ej-picker-label');
        if (label) label.textContent = ejName;
        const groupPill = card?.querySelector('.wo-group-pill');
        if (groupPill) groupPill.textContent = this.exerciseGroupLabel(ejName);
        this.recomputePRBadges(card);
        this.updateCardRank(card);
        this.renderTechnique(card);

        const prevSeries = this.getPreviousSetsForExercise(ejName);
        const isTime = this.cardExerciseType(card) === 'tiempo';
        card.querySelectorAll('.serie-row').forEach((row, idx) => {
            const prev = prevSeries[idx];
            const prevBtn = row.querySelector('button[onclick^="app.applyPreviousSet"], button[onclick^="app.applyPreviousTime"]');
            if (prevBtn) {
                if (isTime) {
                    prevBtn.textContent = prev && isTimeSeries(prev) ? fmtMMSS(prev.tiempoSeg) : '--';
                    prevBtn.setAttribute('onclick', `app.applyPreviousTime(this, '${prev && prev.tiempoSeg ? prev.tiempoSeg : ''}')`);
                } else {
                    prevBtn.textContent = prev ? `${prev.kg} × ${prev.reps}` : '--';
                    prevBtn.setAttribute('onclick', `app.applyPreviousSet(this, '${prev ? prev.kg : ''}', '${prev ? prev.reps : ''}')`);
                }
            }
        });
        this.renderWoPager();
        this.scheduleDraftSave();
    }

    applyPreviousSet(btn, kg, reps) {
        if (!kg && !reps) return;
        const row = btn.closest('.serie-row');
        if (kg) row.querySelector('.serie-kg').value = kg;
        if (reps) row.querySelector('.serie-reps').value = reps;
        this.onSerieInputChange(row.querySelector('.serie-kg'));
    }

    // RONDA 4.12: PR de verdad. Antes se comparaba el 1RM estimado
    // SIN redondear contra el mejor historial REDONDEADO a 1 decimal:
    // repetir 20x8 daba 25,328 > 25,3 y marcaba PR en cada serie.
    // Ahora se compara redondeado contra redondeado y contando las
    // series anteriores de esta misma sesion: repetir peso y reps no
    // es PR, y la primera vez que se hace un ejercicio marca una
    // sola vez (la primera serie que pone la marca).
    recomputePRBadges(card) {
        if (!card) return;
        const ejName = card.querySelector('.gym-ej-nombre')?.value;
        if (!ejName) return;
        let runningBest = this.getBest1RMForExercise(ejName);
        card.querySelectorAll('.serie-row').forEach(row => {
            const badge = row.querySelector('.serie-pr-badge');
            if (!badge) return;
            const kg = parseFloat(row.querySelector('.serie-kg')?.value) || 0;
            const reps = parseInt(row.querySelector('.serie-reps')?.value) || 0;
            const isWarmup = row.dataset.settype === 'warmup';
            const est = Math.round(kg * (1 + 0.0333 * reps) * 10) / 10;
            const isPR = !isWarmup && kg > 0 && reps > 0 && est > runningBest;
            badge.classList.toggle('hidden', !isPR);
            if (!isWarmup && kg > 0 && reps > 0 && est > runningBest) runningBest = est;
        });
        return runningBest;
    }

    onSerieInputChange(inputEl) {
        if (!inputEl) { this.updateLiveGymStats(); return; }
        const row = inputEl.closest('.serie-row');
        if (!row) { this.updateLiveGymStats(); return; }
        const card = inputEl.closest('.gym-ex-card');
        const ejName = card.querySelector('.gym-ej-nombre').value;
        const kg = parseFloat(row.querySelector('.serie-kg').value) || 0;
        const reps = parseInt(row.querySelector('.serie-reps').value) || 0;
        const isWarmup = row.dataset.settype === 'warmup';

        const prevBest = this.getBest1RMForExercise(ejName);
        const est1RM = kg * (1 + 0.0333 * reps);
        this.recomputePRBadges(card);
        // RONDA 2: el rango de la tarjeta se mueve en vivo con el 1RM estimado.
        if (!isWarmup && kg > 0 && reps > 0) this.updateCardRank(card, Math.max(prevBest, est1RM));
        this.updateLiveGymStats();
    }

    toggleSerieComplete(btn) {
        const row = btn.closest('.serie-row');
        const card = btn.closest('.gym-ex-card');
        const isDone = row.dataset.done === 'true';

        if (!isDone) {
            const kgInput = row.querySelector('.serie-kg');
            const repsInput = row.querySelector('.serie-reps');
            if (kgInput && repsInput) {
                if (!kgInput.value && kgInput.placeholder && kgInput.placeholder !== 'kg') {
                    kgInput.value = kgInput.placeholder;
                }
                if (!repsInput.value && repsInput.placeholder && repsInput.placeholder !== 'reps') {
                    repsInput.value = repsInput.placeholder;
                }
            }
            // Si el cronometro de la serie de tiempo sigue corriendo, pararlo
            // y fijar el tiempo acumulado antes de marcarla hecha.
            if (row.dataset.timeRunning === 'true') {
                const timerBtn = row.querySelector('.btn-set-timer');
                if (timerBtn) this.toggleSetTimer(timerBtn);
            }

            row.dataset.done = 'true';
            row.classList.add('serie-completed');
            btn.className = 'btn-serie-check w-9 h-8 rounded-lg bg-emerald-500 text-black font-black flex items-center justify-center transition shadow-md shadow-emerald-500/20';

            sfx.playCheck();
            if (kgInput) this.onSerieInputChange(kgInput); else this.updateLiveGymStats();

            const ejName = card.querySelector('.gym-ej-nombre').value;
            const restSecs = card.querySelector('.gym-ex-rest')?.value || 90;
            // RONDA 4.33: el overlay de descanso dice que viene despues.
            const rows = Array.from(card.querySelectorAll('.serie-row'));
            const nextRow = rows[rows.indexOf(row) + 1];
            let nextLabel = '';
            if (nextRow) {
                const nKg = nextRow.querySelector('.serie-kg')?.value;
                const nReps = nextRow.querySelector('.serie-reps')?.value;
                nextLabel = nextRow.querySelector('.serie-kg')
                    ? `Siguiente: serie ${nextRow.dataset.setnum || ''}${nKg && nReps ? ` · ${nKg} kg × ${nReps}` : ''}`
                    : `Siguiente: serie ${nextRow.dataset.setnum || ''} de tiempo`;
            } else {
                const cards = this.woCards();
                const nextCard = cards[cards.indexOf(card) + 1];
                nextLabel = nextCard
                    ? `Siguiente ejercicio: ${nextCard.querySelector('.gym-ej-nombre')?.value || ''}`
                    : 'Última serie del entreno';
            }
            this.startRestTimer(restSecs, ejName, nextLabel);

            const prBadge = row.querySelector('.serie-pr-badge');
            if (prBadge && !prBadge.classList.contains('hidden')) {
                this.showToast(`🔥 ¡NUEVO RÉCORD (PR) en ${ejName}!`);
            }
        } else {
            row.dataset.done = 'false';
            row.classList.remove('serie-completed');
            btn.className = 'btn-serie-check w-9 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-400 border border-zinc-700 flex items-center justify-center transition';
        }

        this.updateLiveGymStats();
    }

    removeSerieRow(btn) {
        const list = btn.closest('.gym-series-list');
        btn.closest('.serie-row').remove();
        this.recomputePRBadges(list.closest('.gym-ex-card'));
        list.querySelectorAll('.serie-row').forEach((row, i) => {
            row.dataset.setnum = i + 1;
            const numBtn = row.querySelector('.serie-num');
            if (numBtn && (row.dataset.settype || 'normal') === 'normal') {
                numBtn.textContent = i + 1;
            }
        });
        this.updateLiveGymStats();
    }

    agregarSerieGym(btn) {
        const card = btn.closest('.gym-ex-card');
        const seriesList = card.querySelector('.gym-series-list');
        const nextNum = seriesList.querySelectorAll('.serie-row').length + 1;
        const ejName = card.querySelector('.gym-ej-nombre').value;
        const prevSeries = this.getPreviousSetsForExercise(ejName);
        const prev = prevSeries[nextNum - 1];
        const mode = this.cardExerciseType(card);

        const wrapper = document.createElement('div');
        if (mode === 'tiempo') {
            wrapper.innerHTML = this.buildSerieRowHTML(
                nextNum, '', '',
                prev && isTimeSeries(prev) ? fmtMMSS(prev.tiempoSeg) : '--',
                '', prev && prev.tiempoSeg ? String(prev.tiempoSeg) : '',
                'tiempo', 0, false, 'normal'
            );
        } else {
            const lastRow = seriesList.querySelector('.serie-row:last-child');
            const lastKg = lastRow ? lastRow.querySelector('.serie-kg').value : '';
            const lastReps = lastRow ? lastRow.querySelector('.serie-reps').value : '';
            wrapper.innerHTML = this.buildSerieRowHTML(
                nextNum,
                lastKg,
                lastReps,
                prev ? `${prev.kg} × ${prev.reps}` : '--',
                prev ? prev.kg : '',
                prev ? prev.reps : '',
                'peso', 0, false, 'normal'
            );
        }
        seriesList.appendChild(wrapper.firstElementChild);
        safeCreateIcons();
        this.updateLiveGymStats();
        this.scheduleDraftSave();
    }

    updateLiveGymStats() {
        const rows = document.querySelectorAll('#gym-ejercicios-container .serie-row');
        let totalSets = rows.length;
        let doneSets = 0;
        let volume = 0;
        let totalTimeSec = 0;

        rows.forEach(row => {
            const isTimeRow = !row.querySelector('.serie-kg');
            if (row.dataset.done === 'true') {
                doneSets++;
                if (isTimeRow) totalTimeSec += this.getRowTimeSec(row);
                else {
                    const kg = parseFloat(row.querySelector('.serie-kg')?.value) || 0;
                    const reps = parseInt(row.querySelector('.serie-reps')?.value) || 0;
                    volume += kg * reps;
                }
            }
        });

        const setsEl = document.getElementById('gym-live-sets-count');
        const volEl = document.getElementById('gym-live-volume');
        const timeEl = document.getElementById('gym-live-time');
        if (setsEl) setsEl.textContent = `${doneSets} / ${totalSets}`;
        if (volEl) volEl.textContent = `${Math.round(volume).toLocaleString()} kg`;
        if (timeEl) timeEl.textContent = fmtMMSS(totalTimeSec);
        // RONDA 4.33: miniaturas/puntos/resumen se recalculan con las
        // series (marcar la ultima pone el check verde; desmarcar una
        // lo quita), sin tocar la logica de guardado.
        this.renderWoPager();
        this.scheduleDraftSave();
    }

    // ==========================================
    // RONDA 4.33: ENTRENAMIENTO A PANTALLA COMPLETA TIPO SYMMETRY
    // Cada tarjeta .gym-ex-card existente es una subpagina; el resumen
    // (#wo-summary-page) es la ultima. Solo presentacion: el estado
    // sigue viviendo en las tarjetas (series, checks, tipos W/F) y el
    // guardado/PR/rangos/borrador funcionan como antes.
    // ==========================================
    woCards() {
        return Array.from(document.querySelectorAll('#gym-ejercicios-container .gym-ex-card'));
    }
    exerciseGroupLabel(name) {
        const group = EXERCISE_GROUP_MAP[name] || this._customGroups[name] || 'Full Body / Otros';
        const sub = subgroupForExercise(name);
        return sub && sub !== group ? `${group} · ${sub}` : group;
    }
    toggleWoMinimized() {
        this._woMinimized = !this._woMinimized;
        this.renderWoPager();
    }
    toggleWoMenu(btn) {
        const card = btn.closest('.gym-ex-card');
        const menu = card?.querySelector('.wo-menu');
        if (!menu) return;
        const open = menu.classList.toggle('hidden') === false;
        btn.setAttribute('aria-expanded', String(open));
        if (open) safeCreateIcons();
    }
    removeExerciseCard(btn) {
        const card = btn.closest('.gym-ex-card');
        if (!card) return;
        const idx = this.woCards().indexOf(card);
        card.remove();
        // Si se quita el ejercicio en el que estabas, quedarse en la
        // misma posicion (o en el anterior si era el ultimo).
        if (idx >= 0 && this._woPage > idx) this._woPage -= 1;
        this.updateLiveGymStats();
        this.scheduleDraftSave();
    }
    goWoPage(i) {
        const total = this.woCards().length + 1; // ejercicios + resumen
        this._woPage = Math.max(0, Math.min(total - 1, Number.isInteger(i) ? i : 0));
        this.renderWoPager();
        const scroller = this._woPage >= this.woCards().length
            ? document.getElementById('wo-summary-page')
            : document.getElementById('gym-ejercicios-container');
        if (scroller) scroller.scrollTop = 0;
        // Persistir la subpagina ya (borrador + navState), sin esperar
        // al debounce: recargar vuelve a esta misma subpagina.
        this.persistNavState();
        this.saveDraftNow();
    }
    woNext() {
        const n = this.woCards().length;
        if (this._woPage < n) { this.goWoPage(this._woPage + 1); return; }
        // En el resumen, el boton principal finaliza y guarda (mismo
        // submit de siempre, con fecha/nombre obligatorios visibles).
        document.getElementById('form-gym')?.requestSubmit();
    }
    initWoSwipe() {
        const ws = document.getElementById('gym-active-workspace');
        if (!ws || this._woSwipeBound) return;
        this._woSwipeBound = true;
        let startX = null, startY = null;
        ws.addEventListener('touchstart', (e) => {
            const t = e.touches[0];
            startX = t.clientX; startY = t.clientY;
        }, { passive: true });
        ws.addEventListener('touchend', (e) => {
            if (startX == null) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - startX;
            const dy = t.clientY - startY;
            startX = startY = null;
            if (Math.abs(dx) < 60 || Math.abs(dy) > 60) return;
            // No robar el gesto a inputs, selects ni a la fila de
            // miniaturas (que se desplaza en horizontal).
            if (e.target.closest('input, select, textarea, .wo-thumbs, .gym-technique')) return;
            this.goWoPage(this._woPage + (dx < 0 ? 1 : -1));
        }, { passive: true });
    }
    renderWoPager() {
        const ws = document.getElementById('gym-active-workspace');
        if (!ws) return;
        const cards = this.woCards();
        const n = cards.length;
        const total = n + 1;
        if (!Number.isInteger(this._woPage)) this._woPage = 0;
        this._woPage = Math.max(0, Math.min(total - 1, this._woPage));
        const page = this._woPage;
        const active = this.isWorkoutActive && !ws.classList.contains('hidden');
        document.body.classList.toggle('wo-active', active && !this._woMinimized);
        document.body.classList.toggle('wo-minimized', active && !!this._woMinimized);
        cards.forEach((card, i) => card.classList.toggle('hidden', i !== page));
        document.getElementById('wo-summary-page')?.classList.toggle('hidden', page !== n);
        document.getElementById('gym-ejercicios-container')?.classList.toggle('hidden', page === n);

        const label = document.getElementById('wo-page-label');
        if (label) label.textContent = page === n
            ? 'Resumen · última subpágina'
            : `Ejercicio ${page + 1} de ${n} · desliza o usa las flechas`;

        // Miniaturas: series hechas/total; completado = atenuada con
        // check verde en la esquina (se recalcula en cada render).
        const thumbs = document.getElementById('wo-thumbs');
        if (thumbs) {
            const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2)
                .map(w => w[0].toUpperCase()).join('') || '?';
            thumbs.innerHTML = cards.map((card, i) => {
                const name = card.querySelector('.gym-ej-nombre')?.value || 'Ejercicio';
                const rows = card.querySelectorAll('.serie-row');
                const done = Array.from(rows).filter(r => r.dataset.done === 'true').length;
                const complete = rows.length > 0 && done === rows.length;
                return `<button type="button" role="tab" aria-selected="${i === page}" onclick="app.goWoPage(${i})"
                    class="wo-thumb ${complete ? 'wo-thumb-done' : ''} ${i === page ? 'wo-thumb-on' : ''}"
                    aria-label="${escapeHtml(name)}: ${done} de ${rows.length} series${complete ? ', ejercicio completado' : ''}">
                    ${complete ? '<span class="wo-thumb-badge" aria-hidden="true">✓</span>' : ''}
                    <span class="wo-thumb-ini" aria-hidden="true">${escapeHtml(initials(name))}</span>
                    <span class="wo-thumb-name">${escapeHtml(name)}</span>
                    <span class="wo-thumb-count">${done}/${rows.length} series</span>
                </button>`;
            }).join('')
            + `<button type="button" role="tab" aria-selected="${page === n}" onclick="app.goWoPage(${n})"
                    class="wo-thumb wo-thumb-summary ${page === n ? 'wo-thumb-on' : ''}" aria-label="Resumen del entreno">
                    <span class="wo-thumb-ini" aria-hidden="true">✓</span>
                    <span class="wo-thumb-name">Resumen</span>
                    <span class="wo-thumb-count">guardar</span>
                </button>`
            + `<button type="button" onclick="app.addExerciseFromPicker()" class="wo-thumb wo-thumb-add" aria-label="Añadir ejercicio">
                    <span class="wo-thumb-ini" aria-hidden="true">+</span>
                    <span class="wo-thumb-name">Añadir</span>
                </button>`;
        }
        const dots = document.getElementById('wo-dots');
        if (dots) dots.innerHTML = Array.from({ length: total }, (_, i) =>
            `<span class="wo-dot ${i === page ? 'wo-dot-on' : ''}"></span>`).join('');

        const minBtn = document.getElementById('wo-minimize');
        if (minBtn) {
            const icon = this._woMinimized ? 'chevron-up' : 'chevron-down';
            if (minBtn.dataset.icon !== icon) {
                minBtn.dataset.icon = icon;
                minBtn.innerHTML = `<i data-lucide="${icon}" class="w-5 h-5"></i>`;
                safeCreateIcons();
            }
        }
        const prev = document.getElementById('wo-prev');
        if (prev) prev.disabled = page === 0;
        const next = document.getElementById('wo-next');
        if (next) next.textContent = page === n ? 'Finalizar y guardar'
            : (page === n - 1 ? 'Terminar →' : 'Siguiente →');

        // Resumen: una fila por ejercicio, tocable para volver a el.
        const list = document.getElementById('wo-summary-list');
        if (list) {
            list.innerHTML = cards.length ? cards.map((card, i) => {
                const name = card.querySelector('.gym-ej-nombre')?.value || 'Ejercicio';
                const rows = Array.from(card.querySelectorAll('.serie-row'));
                const done = rows.filter(r => r.dataset.done === 'true').length;
                const complete = rows.length > 0 && done === rows.length;
                let best = '';
                if (this.cardExerciseType(card) === 'tiempo') {
                    const secs = rows.map(r => Math.round(this.getRowTimeSec(r))).filter(x => x > 0);
                    if (secs.length) best = `mejor ${fmtMMSS(Math.max(...secs))}`;
                } else {
                    let bestEst = 0;
                    rows.forEach(r => {
                        const kg = parseFloat(r.querySelector('.serie-kg')?.value) || 0;
                        const reps = parseInt(r.querySelector('.serie-reps')?.value) || 0;
                        const est = kg * (1 + 0.0333 * reps);
                        if (kg > 0 && reps > 0 && est > bestEst) { bestEst = est; best = `mejor ${kg} × ${reps}`; }
                    });
                }
                const hasPR = !!card.querySelector('.serie-pr-badge:not(.hidden)');
                return `<button type="button" onclick="app.goWoPage(${i})" class="wo-summary-row">
                    <span class="wo-summary-row-main"><strong>${escapeHtml(name)}</strong>
                    <span>${done}/${rows.length} series${best ? ' · ' + escapeHtml(best) : ''}</span></span>
                    ${hasPR ? '<span class="wo-pr-badge">PR</span>' : ''}
                    <span class="wo-summary-check ${complete ? 'wo-summary-check-on' : ''}" aria-hidden="true">✓</span>
                </button>`;
            }).join('') : '<p class="wo-hint">Aún no hay ejercicios. Añade uno con «+ Ejercicio».</p>';
        }
    }

    cargarRutinaPlantilla() {
        const val = document.getElementById('gym-routine-select')?.value;
        if (!val) { this.showToast("Selecciona una plantilla de rutina primero.", "error"); return; }

        const presets = {
            explosiva: {
                nombre: 'Fuerza Explosiva Atletismo (Pierna)',
                ejercicios: [
                    { ejercicio: 'Power Clean', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '180' },
                    { ejercicio: 'Sentadilla Profunda', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '180' },
                    { ejercicio: 'Hip Thrust', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '120' },
                    { ejercicio: 'Sentadilla Búlgara', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '90' }
                ]
            },
            torso: {
                nombre: 'Tren Superior & Potencia',
                ejercicios: [
                    { ejercicio: 'Press Banca', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '150' },
                    { ejercicio: 'Press Militar', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '120' },
                    { ejercicio: 'Peso Muerto', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '180' }
                ]
            },
            fullbody: {
                nombre: 'Full Body Velocista / Saltador',
                ejercicios: [
                    { ejercicio: 'Power Clean', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '180' },
                    { ejercicio: 'Sentadilla Profunda', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '150' },
                    { ejercicio: 'Press Banca', series: [{kg:'',reps:''},{kg:'',reps:''},{kg:'',reps:''}], rest: '120' }
                ]
            }
        };

        let chosen = presets[val];
        if (!chosen && val.startsWith('custom_')) {
            const idx = parseInt(val.replace('custom_', ''));
            chosen = this.data.customRoutines?.[idx];
        }
        if (!chosen) return;

        document.getElementById('gym-nombre').value = chosen.nombre;
        const container = document.getElementById('gym-ejercicios-container');
        container.innerHTML = '';
        chosen.ejercicios.forEach(item => {
            this.agregarEjercicioGym(item.ejercicio, item.series, item.rest || '90', item.tipo || null);
        });
        this._woPage = 0;
        this.renderWoPager();
        this.showToast(`Rutina "${chosen.nombre}" cargada`);
    }

    async guardarRutinaPersonalizada() { this.openRoutineModal(); }

    renderCustomRoutinesDropdown() {
        const baseHTML = `
            <option value="explosiva">⚡ Fuerza Explosiva Atletismo (Pierna)</option>
            <option value="torso">💪 Tren Superior &amp; Potencia</option>
            <option value="fullbody">🔥 Full Body Velocista / Saltador</option>
        `;
        let customHTML = '';
        (this.data.customRoutines || []).forEach((r, idx) => {
            customHTML += `<option value="custom_${idx}">⭐ ${r.nombre}</option>`;
        });

        const sel = document.getElementById('gym-routine-select');
        if (sel) sel.innerHTML = `<option value="">-- Seleccionar Plantilla --</option>` + baseHTML + customHTML;

        const preSel = document.getElementById('gym-pre-routine-select');
        if (preSel) preSel.innerHTML = `<option value="">Entrenamiento Libre (Vacío)</option>` + baseHTML + customHTML;
    }

    // ==========================================
    // MODAL RESUMEN POST-ENTRENAMIENTO
    // ==========================================
    openWorkoutSummaryModal(summaryData) {
        const modal = document.getElementById('workout-summary-modal');
        if (!modal) return;

        document.getElementById('summary-workout-title').textContent = summaryData.nombre;
        document.getElementById('summary-workout-date').textContent = summaryData.fecha;
        document.getElementById('summary-duration').textContent = summaryData.duracion;
        document.getElementById('summary-volume').textContent = `${summaryData.volumenTotal.toLocaleString()} kg`;
        const timeRow = document.getElementById('summary-time-row');
        if (timeRow) {
            timeRow.classList.toggle('hidden', !(summaryData.tiempoTotal > 0));
            const timeEl = document.getElementById('summary-time');
            if (timeEl) timeEl.textContent = fmtMMSS(summaryData.tiempoTotal || 0);
        }
        document.getElementById('summary-sets').textContent = summaryData.totalSeries;

        const highlightsEl = document.getElementById('summary-highlights');
        let badgesHTML = '';

        if (summaryData.rankUps.length > 0) {
            badgesHTML += summaryData.rankUps.map(ru => `
                <div class="bg-amber-500/15 border border-amber-500/40 px-3 py-2 rounded-lg text-xs font-bold text-amber-300 flex items-center gap-2">
                    <i data-lucide="arrow-up-circle" class="w-4 h-4 text-amber-400 shrink-0"></i>
                    <span>Subida de Rango: ${ru}</span>
                </div>
            `).join('');
        }

        if (summaryData.prs.length > 0) {
            badgesHTML += summaryData.prs.map(pr => `
                <div class="bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 rounded-lg text-xs font-bold text-emerald-300 flex items-center gap-2">
                    <i data-lucide="flame" class="w-4 h-4 text-emerald-400 shrink-0"></i>
                    <span>Nuevo Récord Personal: ${pr}</span>
                </div>
            `).join('');
        }

        if (!badgesHTML) {
            badgesHTML = `
                <div class="bg-[#121216] border border-zinc-800 px-3 py-2.5 rounded-lg text-xs text-zinc-400 text-center">
                    ¡Gran trabajo de consistencia! Cada sesión suma para subir de división.
                </div>
            `;
        }

        highlightsEl.innerHTML = badgesHTML;

        const exercisesSummary = summaryData.ejercicios.map(e =>
            `• ${e.ejercicio}: ${e.series.map(sv => isTimeSeries(sv) ? fmtMMSS(sv.tiempoSeg) : `${sv.kg}kg×${sv.reps}`).join(', ')}`
        ).join('\n');

        this.lastSummaryText = `🏋️‍♂️ ATHLETICS PRO - ${summaryData.nombre} (${summaryData.fecha})\n⏱️ Duración: ${summaryData.duracion} | 📦 Volumen: ${summaryData.volumenTotal.toLocaleString()} kg${summaryData.tiempoTotal > 0 ? ` | ⏱ Tiempo: ${fmtMMSS(summaryData.tiempoTotal)}` : ''}\n\n${exercisesSummary}`;

        modal.classList.remove('hidden');
        safeCreateIcons();
    }

    closeWorkoutSummaryModal() {
        document.getElementById('workout-summary-modal')?.classList.add('hidden');
    }

    async copyWorkoutSummary() {
        if (!this.lastSummaryText) return;
        try {
            await navigator.clipboard.writeText(this.lastSummaryText);
            this.showToast("📋 Resumen copiado al portapapeles");
        } catch (e) {
            this.showToast("No se pudo copiar automáticamente");
        }
    }

    // ==========================================
    // TOP GLOBAL DE GIMNASIO (PESO + REPS)
    // ==========================================
    // RONDA 4.1 (sospecha 15): dos llamadas solapadas compartian la misma
    // descarga y se pisaban al pintar. Se memoiza la promesa en curso y
    // cada llamada lleva una generacion: si llega otra mas nueva, la vieja
    // ya no reescribe el tbody.
    renderGymTopGlobal() {
        if (this._gymTopPromise) return this._gymTopPromise;
        this._gymTopPromise = this._renderGymTopGlobalInner()
            .finally(() => { this._gymTopPromise = null; });
        return this._gymTopPromise;
    }

    async _renderGymTopGlobalInner() {
        const gen = ++this._gymTopGen;
        const selectEl = document.getElementById('gym-top-exercise-select');
        const sortEl = document.getElementById('gym-top-sort-select');
        const tbody = document.getElementById('gym-top-table-body');
        if (!selectEl || !tbody) return;

        const prevSelection = selectEl.value;
        tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-zinc-500">Calculando ranking mundial de fuerza...</td></tr>`;

        try {
            // MEJORA-V2: cache 60 s; saveToCloud() la invalida, asi que tras guardar
            // siempre se recalcula. Evita descargar toda la coleccion en cada renderAll().
            let usersDocs, allExercises;
            if (this._gymTopCache && Date.now() - this._gymTopCache.at < 60000) {
                usersDocs = this._gymTopCache.docs;
                allExercises = new Set(this._gymTopCache.exercises);
            } else {
                const qs = await getDocs(collection(db, "atletismo_users"));
                allExercises = new Set(this.data.ejerciciosCatalogo);
                usersDocs = [];
                qs.forEach(docSnap => {
                    const d = docSnap.data();
                    if (!d.userId) return;
                    usersDocs.push(d);
                    d.gym?.forEach(ses => ses.ejercicios?.forEach(e => allExercises.add(e.ejercicio)));
                    d.tests?.forEach(t => { if (t.tipo === 'gimnasio' && t.ejercicio) allExercises.add(t.ejercicio); });
                });
                this._gymTopCache = { at: Date.now(), docs: usersDocs, exercises: Array.from(allExercises) };
            }
            if (gen !== this._gymTopGen) return; // llego otra llamada mas nueva

            const sortedExList = Array.from(allExercises);
            selectEl.innerHTML = exerciseOptionsHTML(sortedExList, prevSelection, '', this._customGroups);
            if (sortedExList.includes(prevSelection)) selectEl.value = prevSelection;

            const chosenEx = selectEl.value;
            const sortMode = sortEl?.value || '1rm';
            const leaderboard = [];

            usersDocs.forEach(d => {
                const rawName = d.userName && d.userName.trim() !== "" ? d.userName : (d.userEmail ? d.userEmail.split('@')[0] : "Atleta");
                const uniqueId = d.userId.substring(0, 4).toUpperCase();
                const athleteName = d.userName && d.userName.trim() !== "" ? d.userName : `${rawName} #${uniqueId}`;
                const bw = parseFloat(d.bodyWeight) || 75;

                let best1RM = 0;
                let maxKg = 0;
                let bestSetLabel = '';
                let bestDate = '';

                d.gym?.forEach(ses => {
                    ses.ejercicios?.forEach(e => {
                        if (e.ejercicio === chosenEx) {
                            e.series?.forEach(s => {
                                const kg = parseFloat(s.kg) || 0;
                                const reps = parseInt(s.reps) || 0;
                                if (kg > 0 && reps > 0) {
                                    const est = kg * (1 + 0.0333 * reps);
                                    if (kg > maxKg) maxKg = kg;
                                    if (est > best1RM) {
                                        best1RM = est;
                                        bestSetLabel = `${kg} kg × ${reps} reps`;
                                        bestDate = ses.fecha || '';
                                    }
                                }
                            });
                        }
                    });
                });

                d.tests?.forEach(t => {
                    if (t.tipo === 'gimnasio' && t.ejercicio === chosenEx) {
                        const est = parseFloat(t.resultado) || 0;
                        const kg = parseFloat(t.peso) || est;
                        if (kg > maxKg) maxKg = kg;
                        if (est > best1RM) {
                            best1RM = est;
                            bestSetLabel = t.peso && t.reps ? `${t.peso} kg × ${t.reps} reps` : `Test 1RM: ${est} kg`;
                            bestDate = t.fecha || '';
                        }
                    }
                });

                if (best1RM === 0 && d.rmBase?.[chosenEx] > 0) {
                    best1RM = parseFloat(d.rmBase[chosenEx]);
                    maxKg = best1RM;
                    bestSetLabel = `1RM Base: ${best1RM} kg`;
                    bestDate = 'Registrado';
                }

                if (best1RM > 0) {
                    const rounded1RM = Math.round(best1RM * 10) / 10;
                    const rank = this.calculateExerciseRank(chosenEx, rounded1RM, bw);
                    leaderboard.push({
                        name: athleteName,
                        isMe: d.userId === this.currentUser?.uid,
                        bestSetLabel,
                        bestDate,
                        oneRM: rounded1RM,
                        maxKg,
                        relativeRatio: parseFloat((rounded1RM / bw).toFixed(2)),
                        rank
                    });
                }
            });

            leaderboard.sort((a, b) => {
                if (sortMode === 'maxkg') return b.maxKg - a.maxKg;
                if (sortMode === 'relative') return b.relativeRatio - a.relativeRatio;
                return b.oneRM - a.oneRM;
            });

            if (leaderboard.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-zinc-500">Aún no hay levantamientos registrados para <strong>${chosenEx}</strong>. ¡Sé el primero en entrar al Top!</td></tr>`;
                return;
            }

            tbody.innerHTML = leaderboard.map((item, idx) => {
                let medal = `<span class="text-zinc-500 font-bold">#${idx + 1}</span>`;
                if (idx === 0) medal = `<span class="text-xl">🥇</span>`;
                if (idx === 1) medal = `<span class="text-xl">🥈</span>`;
                if (idx === 2) medal = `<span class="text-xl">🥉</span>`;
                const pillOlympicClass = item.rank.isOlympic ? 'rank-olympic-pill' : '';

                return `
                    <tr class="${item.isMe ? 'bg-amber-500/10' : 'hover:bg-[#1a1a20]'} transition">
                        <td class="py-3 px-4 font-bold">${medal}</td>
                        <td class="py-3 px-4">
                            <div class="font-bold text-white flex items-center gap-2">
                                <span>${escapeHtml(item.name)}</span>
                                ${item.isMe ? '<span class="text-[9px] bg-amber-500 text-black font-black px-1.5 py-0.5 rounded uppercase">Tú</span>' : ''}
                            </div>
                            <span class="text-[10px] text-zinc-500">${item.bestDate}</span>
                        </td>
                        <td class="py-3 px-4">
                            <span class="text-[10px] font-black px-2.5 py-1 rounded uppercase inline-block ${pillOlympicClass}" style="background: ${item.rank.bg}; color: ${item.rank.color}; border: 1px solid ${item.rank.border}">
                                ${item.rank.name}
                            </span>
                        </td>
                        <td class="py-3 px-4 text-right font-extrabold text-zinc-200">${item.bestSetLabel}</td>
                        <td class="py-3 px-4 text-right">
                            <span class="text-amber-400 font-black text-base">${item.oneRM} kg</span>
                            <span class="block text-[10px] text-zinc-500">${item.relativeRatio}× PC</span>
                        </td>
                    </tr>
                `;
            }).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-red-400">Error al cargar el Top Global de Gimnasio.</td></tr>`;
        }
    }

    // ==========================================
    // CALCULADORA % 1RM + VISUALIZADOR DE DISCOS
    // ==========================================
    setCalcPct(pct) {
        const slider = document.getElementById('calc-pct-slider');
        if (slider) {
            slider.value = pct;
            this.actualizarCalculadoraSlider();
        }
    }

    actualizarCalculadoraSlider() {
        const ejSelect = document.getElementById('calc-ejercicio-select');
        const slider = document.getElementById('calc-pct-slider');
        const pctDisplay = document.getElementById('calc-pct-display');
        const resultKg = document.getElementById('calc-kilos-result');
        const info1rm = document.getElementById('calc-1rm-info');
        const subtext = document.getElementById('calc-kilos-subtext');

        if(!ejSelect || !slider) return;

        const ejNombre = ejSelect.value;
        const pct = parseInt(slider.value);
        pctDisplay.textContent = `${pct}%`;

        const rm = this.getBest1RMForExercise(ejNombre);
        if (rm > 0) {
            info1rm.innerHTML = `1RM Registrado: <strong class="text-amber-400">${rm} kg</strong>`;
            const kilos = parseFloat(((rm * pct) / 100).toFixed(1));
            resultKg.textContent = `${kilos} kg`;
            subtext.textContent = `${pct}% de tu 1RM (${rm} kg)`;
            this.renderBarbellPlates(kilos);
        } else {
            info1rm.innerHTML = `1RM Registrado: <strong class="text-zinc-500">Sin marcas (-- kg)</strong>`;
            resultKg.textContent = `-- kg`;
            subtext.textContent = `Registra series o un test`;
            this.renderBarbellPlates(0);
        }
    }

    renderBarbellPlates(targetWeight) {
        const textEl = document.getElementById('calc-plates-text');
        const visualEl = document.getElementById('calc-barbell-visual');
        const barWeight = parseFloat(document.getElementById('calc-bar-weight')?.value ?? 20);
        if (!textEl || !visualEl) return;

        if (!targetWeight || targetWeight <= barWeight) {
            textEl.textContent = barWeight > 0 ? `Solo barra (${barWeight} kg)` : 'Sin carga';
            visualEl.innerHTML = `
                <div class="flex items-center">
                    <div class="w-32 h-2.5 bg-zinc-500 rounded-l"></div>
                    <div class="w-2.5 h-6 bg-zinc-400 rounded-sm"></div>
                    <div class="w-12 h-3.5 bg-zinc-600 rounded-r"></div>
                </div>
            `;
            return;
        }

        let perSide = (targetWeight - barWeight) / 2;
        const plateCatalog = [
            { w: 25, bg: '#ef4444', text: '#fff', h: 'h-11', label: '25' },
            { w: 20, bg: '#3b82f6', text: '#fff', h: 'h-11', label: '20' },
            { w: 15, bg: '#eab308', text: '#000', h: 'h-10', label: '15' },
            { w: 10, bg: '#22c55e', text: '#fff', h: 'h-9', label: '10' },
            { w: 5,  bg: '#f4f4f5', text: '#000', h: 'h-8', label: '5' },
            { w: 2.5, bg: '#18181b', text: '#f87171', h: 'h-7', label: '2.5' },
            { w: 1.25, bg: '#a1a1aa', text: '#000', h: 'h-6', label: '1.25' }
        ];

        const chosenPlates = [];
        for (const p of plateCatalog) {
            while (perSide >= p.w - 0.01) {
                chosenPlates.push(p);
                perSide -= p.w;
            }
        }
        // RONDA 4.1 (bug 12): el resto por lado que no cubre ningun disco
        // ya no se ignora: se avisa en el texto.
        const remainderTxt = perSide >= 0.05 ? ` + ${fmtRemainderKg(perSide)} kg/lado sin disco exacto` : '';

        if (chosenPlates.length === 0) {
            textEl.textContent = `Barra (${barWeight} kg) + microcarga (< 1.25 kg/lado)${remainderTxt}`;
        } else {
            const counts = {};
            chosenPlates.forEach(p => { counts[p.label] = (counts[p.label] || 0) + 1; });
            textEl.textContent = Object.entries(counts).map(([lbl, cnt]) => `${cnt}×${lbl}kg`).join(' + ') + remainderTxt;
        }

        const platesHTML = chosenPlates.map(p => `
            <div class="${p.h} px-1.5 rounded-sm flex items-center justify-center text-[9px] font-black border border-black/40 shadow" style="background: ${p.bg}; color: ${p.text}">
                ${p.label}
            </div>
        `).join('');

        visualEl.innerHTML = `
            <div class="flex items-center gap-0.5">
                <div class="w-14 h-2.5 bg-zinc-500 rounded-l"></div>
                <div class="w-2 h-6 bg-zinc-400 rounded-sm mr-0.5"></div>
                ${platesHTML}
                <div class="w-5 h-3.5 bg-zinc-600 rounded-r ml-0.5"></div>
            </div>
        `;
    }

    // ==========================================
    // MAPA DE CONSISTENCIA (12 SEMANAS)
    // ==========================================
    renderConsistencyHeatmap() {
        const container = document.getElementById('dash-consistency-heatmap');
        const activeDaysEl = document.getElementById('dash-active-days');
        if (!container) return;

        const countsByDate = {};
        const addDates = (arr) => {
            if (!arr) return;
            arr.forEach(item => {
                if (item.fecha) {
                    countsByDate[item.fecha] = (countsByDate[item.fecha] || 0) + 1;
                }
            });
        };

        addDates(this.data.gym);
        addDates(this.data.especifico);
        addDates(this.data.tests);
        addDates(this.data.competiciones);

        const today = new Date();
        let activeDaysCount = 0;
        let columnsHTML = '';

        for (let week = 11; week >= 0; week--) {
            let weekCells = '';
            for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
                const daysAgo = week * 7 + dayOffset;
                const d = new Date(today);
                d.setDate(today.getDate() - daysAgo);
                const iso = d.toISOString().split('T')[0];
                const count = countsByDate[iso] || 0;
                if (count > 0) activeDaysCount++;

                let cellClass = 'bg-zinc-800/70 border-zinc-700/40';
                if (count === 1) cellClass = 'bg-emerald-800/90 border-emerald-600/50';
                else if (count === 2) cellClass = 'bg-emerald-600 border-emerald-400/60';
                else if (count >= 3) cellClass = 'bg-emerald-400 border-emerald-200';

                weekCells += `<div class="w-full aspect-square rounded-sm border ${cellClass} transition hover:scale-110" title="${iso}: ${count} ${count === 1 ? 'sesión' : 'sesiones'}"></div>`;
            }
            columnsHTML += `<div class="flex flex-col gap-1.5">${weekCells}</div>`;
        }

        container.innerHTML = columnsHTML;
        if (activeDaysEl) activeDaysEl.textContent = `${activeDaysCount} días`;
    }

    // RONDA 4.8: instalacion como app independiente (sin barra del
    // navegador). El boton de Copia de seguridad esta siempre visible:
    // si el navegador ofrece el instalador se lanza; si no, se explica
    // como hacerlo y por que un acceso directo viejo abre en Brave.
    isStandaloneApp() {
        return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }
    updateInstallState() {
        const el = document.getElementById('install-state');
        const btn = document.getElementById('btn-install-app-card');
        if (!el) return;
        if (this.isStandaloneApp()) {
            el.textContent = 'Ya estás dentro de la app instalada: se abre sola, sin barra del navegador.';
            if (btn) btn.textContent = 'App instalada';
        } else if (this.deferredPrompt) {
            el.textContent = 'Este navegador permite instalarla como app independiente. Pulsa «Instalar app».';
            if (btn) btn.textContent = 'Instalar app';
        } else {
            el.textContent = 'Si al tocar el icono se abre dentro de Brave o de otro navegador, tienes un acceso directo viejo: bórralo y vuelve a instalarla con «Instalar app» del menú del navegador, no con «Añadir a pantalla de inicio».';
            if (btn) btn.textContent = 'Instalar app';
        }
    }
    async installPWA() {
        if (this.isStandaloneApp()) { this.updateInstallState(); return; }
        if (this.deferredPrompt) {
            const promptEvent = this.deferredPrompt;
            this.deferredPrompt = null;
            promptEvent.prompt();
            const choiceResult = await promptEvent.userChoice.catch(() => null);
            if (choiceResult?.outcome === 'accepted') document.getElementById('btn-install-pwa')?.classList.add('hidden');
            this.updateInstallState();
            return;
        }
        const msg = location.protocol === 'file:'
            ? 'Estás abriendo Athletics Pro desde el archivo local del ZIP, y desde un archivo local el navegador no puede instalarla.\n\nAbre el enlace web en Chrome, borra el acceso directo viejo si lo tienes, y elige «Instalar app» en el menú del navegador. No elijas «Añadir a pantalla de inicio», porque eso solo crea un acceso directo que sigue abriéndose en el navegador.'
            : 'Este navegador no ha ofrecido el instalador automático.\n\nBorra el acceso directo viejo de la pantalla de inicio, abre el menú del navegador (los tres puntos) y elige «Instalar app». No elijas «Añadir a pantalla de inicio», porque eso solo crea un acceso directo que sigue abriéndose en Brave o en el navegador que uses, con su barra. Si Brave te sigue enseñando su interfaz, prueba a instalarla desde Chrome.';
        if (typeof this.showConfirm === 'function') {
            await this.showConfirm({ title: 'Instalar como app', message: msg, confirmText: 'Entendido', cancelText: 'Cerrar' }).catch(() => {});
        } else {
            this.showToast(msg, 'info');
        }
    }

    // RONDA 4.1 (P1-9): icono por tipo, role="status", duracion 4 s.
    showToast(message, type = '') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = 'toast' + (type === 'success' ? ' toast-success' : type === 'error' ? ' toast-error' : type === 'info' ? ' toast-info' : '');
        toast.setAttribute('role', 'status');
        const icon = type === 'error' ? 'alert-triangle' : type === 'info' ? 'info' : 'check-circle';
        toast.innerHTML = `<div class="flex items-center gap-2"><i data-lucide="${icon}" class="w-4 h-4 shrink-0"></i><span>${message}</span></div>`;
        container.appendChild(toast);
        safeCreateIcons();
        setTimeout(() => { if(toast.parentElement) toast.remove(); }, 4000);
    }

    showAuthError(msg) {
        const err = document.getElementById('auth-error');
        if (err) {
            err.textContent = msg;
            err.classList.remove('hidden');
        }
    }

    // RONDA 4.1 (bug 2): al cerrar sesion se limpia el borrador y se
    // paran descanso y reloj de sesion, para que el siguiente usuario no
    // herede el entreno ni el temporizador del anterior.
    logout() {
        try { this.clearGymDraft(); } catch (e) {}
        this.stopRestTimer();
        this.stopSessionClock();
        this.isWorkoutActive = false;
        this._pendingDraft = null;
        this._dataLoaded = false;
        document.body.classList.remove('tiene-descanso');
        this._woPage = 0;
        this._woMinimized = false;
        document.getElementById('gym-active-workspace')?.classList.add('hidden');
        document.getElementById('gym-preworkout-launcher')?.classList.remove('hidden');
        this.renderWoPager();
        signOut(auth);
    }

    // RONDA 4.18: entrada directa a Tests (acceso rápido de Inicio).
    openTests() {
        this._gymView = 'tests';
        this.switchTab('gimnasio');
    }

    switchTab(tabId) {
        // RONDA 4.18: 'tests' ya no es pestaña principal; cualquier
        // llamada antigua (editar un test, verificar 1RM) aterriza en
        // Gimnasio > Tests fijando la sub-vista antes de persistir.
        if (tabId === 'tests') { this.openTests(); return; }
        // RONDA 4.4: la pestaña se persiste para volver a ella al recargar.
        this._currentTab = tabId;
        this.persistNavState();
        document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
        document.getElementById(`tab-${tabId}`)?.classList.remove('hidden');

        // RONDA 4: solo se alterna la clase 'active'; nunca se reescribe
        // className (antes borraba clases extra, p. ej. el ambar de Arcade
        // o el azul de Ranking). Ver PLAN-V4 §6.2 riesgo 1.
        document.querySelectorAll('.tab-btn').forEach(btn => {
            const active = btn.dataset.target === tabId;
            btn.classList.toggle('active', active);
            if (active) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
        });

        // MEJORA-V2: la navegacion inferior movil refleja la pestaña activa.
        // RONDA 4.1 (P0-3): tambien la hoja "Mas" y aria-current en ambas.
        document.querySelectorAll('.bottom-nav-btn, .more-nav-btn').forEach(btn => {
            const active = btn.dataset.target === tabId;
            btn.classList.toggle('active', active);
            if (active) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
        });

        setTimeout(() => this.renderCharts(), 50);
        if(tabId === 'gimnasio') this.switchGymView(this._gymView || 'entrenar');
        if(tabId === 'especifico') this.switchEspView(this._espView || 'guia');
        if(tabId === 'competiciones') this.switchCompView(this._compView || 'records');
        if(tabId === 'ranking') this.updateRankingDropdown();
        if(tabId === 'copia') this.renderBackupCounts();
        if(tabId === 'antropometria') this.renderAnthropometry();
    }

    // RONDA 4.1 (P0-3): hoja "Mas" de la barra inferior (5 + Mas):
    // Arcade, Ranking y Copia no caben en 5 botones y viven aqui.
    openMoreSheet() {
        document.getElementById('more-sheet')?.classList.remove('hidden');
    }
    closeMoreSheet() {
        document.getElementById('more-sheet')?.classList.add('hidden');
    }

    // RONDA 4: sub-vistas de Gimnasio (Entrenar / Rangos / Tests / Historial / Top).
    // Las demas siguen en el DOM (ocultas con 'hidden'), asi renderAll()
    // no se rompe. Al mostrar una vista se refresca lo que le pertenece y
    // se repintan las graficas: un canvas en una sub-vista oculta no se
    // pinta hasta que se muestra (PLAN-V4 §6.2 riesgo 3).
    switchGymView(view) {
        // 4.19: vista desconocida (mezcla de versiones por cache) cae a
        // Entrenar en vez de ocultar todas y dejar Gimnasio en blanco.
        if (!GYM_VIEWS.includes(view)) view = 'entrenar';
        this._gymView = view;
        // RONDA 4.4: la sub-vista se persiste junto a la pestaña.
        this.persistNavState();
        document.querySelectorAll('.gym-subtab[data-gym-view]').forEach(btn => {
            const active = btn.dataset.gymView === view;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        GYM_VIEWS.forEach(v => {
            document.getElementById(`gym-view-${v}`)?.classList.toggle('hidden', v !== view);
        });
        if (view === 'entrenar') this.actualizarCalculadoraSlider();
        if (view === 'rangos') this.renderOlympicRanks();
        // 4.19: al entrar en Tests se repinta su lista y formulario con
        // los datos actuales, sin depender de que renderAll() corriera
        // con la sub-vista visible.
        if (view === 'tests') { this.renderTestsList(); this.setTestType(this.activeTestType || 'lanzamientos'); }
        if (view === 'top') this.renderGymTopGlobal();
        this.renderCharts();
    }

    // ==========================================
    // RONDA 4.29: sub-vistas de Especifico (Guia / Registrar /
    // Historial) y guia tecnica por disciplinas. Registrar e
    // Historial son las tarjetas de siempre, intactas; la guia se
    // suma sin quitar nada. Las sesiones tecnicas se guardan en
    // especifico[] con un campo opcional guia{} (ver
    // guardarSesionGuia) y el estado de la guia en guiaPerfil{}.
    // ==========================================
    switchEspView(view) {
        if (!ESP_VIEWS.includes(view)) view = 'guia';
        this._espView = view;
        this.persistNavState();
        this.paintEspViewLight();
        if (view === 'guia') this.renderGuia();
        if (view === 'historial') this.renderEspecificoList();
    }
    // ==========================================
    // RONDA 4.31: sub-vistas de Competiciones (Records y evolucion /
    // Registrar competicion / Historial). Las tres tarjetas de siempre
    // repartidas, sin perder ni duplicar nada: PB + grafica de
    // evolucion (con su selector de disciplina) en Records, el
    // formulario intacto en Registrar (viento/intentos/progresion/
    // combinadas segun disciplina) y buscador + lista con
    // editar/borrar en Historial. Las vistas ocultas quedan en el DOM,
    // asi el borrador del formulario se conserva al cambiar de
    // subapartado. Sin campos nuevos: compView vive en navState
    // (localStorage), nunca en Firestore.
    // ==========================================
    switchCompView(view) {
        if (!COMP_VIEWS.includes(view)) view = 'records';
        this._compView = view;
        this.persistNavState();
        this.paintCompViewLight();
        if (view === 'records') {
            this.renderPBSummary(this.computePBs());
            // El canvas en una sub-vista oculta no se pinta: se repinta
            // ya visible (mismo criterio que Gimnasio/Tests).
            setTimeout(() => this.renderCharts(), 50);
            safeCreateIcons();
        }
        if (view === 'historial') { this.renderCompeticionesList(); safeCreateIcons(); }
    }
    // Perfil de guia de una disciplina (lectura defensiva: un
    // documento viejo no trae guiaPerfil y se lee como {}).
    guiaPerfilDisc(id, crear) {
        if (!this.data.guiaPerfil || typeof this.data.guiaPerfil !== 'object') this.data.guiaPerfil = {};
        if (!this.data.guiaPerfil.disciplinas || typeof this.data.guiaPerfil.disciplinas !== 'object') {
            if (!crear) return {};
            this.data.guiaPerfil.disciplinas = {};
        }
        let d = this.data.guiaPerfil.disciplinas[id];
        if (!d || typeof d !== 'object') {
            if (!crear) return {};
            d = {};
            this.data.guiaPerfil.disciplinas[id] = d;
        }
        return d;
    }
    // 4.30: ninguna disciplina es «la tuya» hasta que el usuario
    // la elige. Sin eleccion explicita en guiaPerfil{} no hay
    // principal (antes jabalina salia fija para todas las cuentas).
    guiaDisciplinaPrincipalMeta() {
        const id = this.data.guiaPerfil && this.data.guiaPerfil.disciplinaPrincipal;
        return guiaDisciplinaMeta(id);
    }
    async elegirDisciplinaGuia(id) {
        const meta = guiaDisciplinaMeta(id);
        if (!meta) return;
        if (!this.data.guiaPerfil || typeof this.data.guiaPerfil !== 'object') this.data.guiaPerfil = {};
        this.data.guiaPerfil.disciplinaPrincipal = id;
        await this.saveToCloud();
        this.showToast(`«${meta.nombreCorto}» es ahora tu disciplina`, 'success');
        this.renderGuia();
        // En la lista, subir para que se vea el hero recien creado.
        if (!this._guiaDisciplina) this.guiaScrollTop();
    }
    guiaScrollTop() {
        // El segmentado es sticky: scrollIntoView sobre el no mueve
        // la pagina (ya esta "visible" pegado). Se calcula desde la
        // seccion, que no es sticky, dejando sitio a la cabecera.
        const sec = document.getElementById('tab-especifico');
        if (!sec) return;
        const y = sec.getBoundingClientRect().top + window.scrollY - 150;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
    openGuiaDisciplina(id) {
        if (!guiaDisciplinaMeta(id)) return;
        this._guiaDisciplina = id;
        this._guiaFase = null;
        this._guiaSesion = false;
        this._guiaDraft = null;
        this._guiaError = null;
        this.persistNavState();
        this.renderGuia();
        this.guiaScrollTop();
    }
    openGuiaFase(faseId) {
        this._guiaFase = faseId || null;
        this._guiaSesion = false;
        this._guiaDraft = null;
        this.persistNavState();
        this.renderGuia();
        this.guiaScrollTop();
    }
    guiaBack() {
        if (this._guiaSesion) { this._guiaSesion = false; this._guiaDraft = null; }
        else if (this._guiaFase) this._guiaFase = null;
        else this._guiaDisciplina = null;
        this.persistNavState();
        this.renderGuia();
        this.guiaScrollTop();
    }
    // Continuar desde el hero: a la fase en trabajo si la hay, si no
    // a la lista de fases de la disciplina principal.
    guiaContinuar() {
        const meta = this.guiaDisciplinaPrincipalMeta();
        if (!meta) return;
        const perfil = this.guiaPerfilDisc(meta.id, false);
        this._guiaDisciplina = meta.id;
        this._guiaFase = perfil.faseEnTrabajo || null;
        this._guiaSesion = false;
        this._guiaDraft = null;
        this._guiaError = null;
        this.persistNavState();
        this.renderGuia();
        this.guiaScrollTop();
    }
    async marcarFaseEnTrabajo(faseId, faseNombre) {
        const id = this._guiaDisciplina;
        if (!id) return;
        const perfil = this.guiaPerfilDisc(id, true);
        if (perfil.faseEnTrabajo === faseId) {
            delete perfil.faseEnTrabajo;
            delete perfil.faseEnTrabajoNombre;
            this.showToast('Fase quitada de «en trabajo»', 'info');
        } else {
            perfil.faseEnTrabajo = faseId;
            perfil.faseEnTrabajoNombre = faseNombre || faseId;
            this.showToast(`«${faseNombre || faseId}» es tu fase en trabajo`, 'success');
        }
        await this.saveToCloud();
        this.renderGuia();
    }
    async guardarNotasFase() {
        const id = this._guiaDisciplina, faseId = this._guiaFase;
        if (!id || !faseId) return;
        const propia = (document.getElementById('guia-nota-propia')?.value || '').trim();
        const entrenador = (document.getElementById('guia-nota-entrenador')?.value || '').trim();
        const perfil = this.guiaPerfilDisc(id, true);
        if (!perfil.notasFase || typeof perfil.notasFase !== 'object') perfil.notasFase = {};
        if (!perfil.notaEntrenadorFase || typeof perfil.notaEntrenadorFase !== 'object') perfil.notaEntrenadorFase = {};
        if (propia) perfil.notasFase[faseId] = propia; else delete perfil.notasFase[faseId];
        if (entrenador) perfil.notaEntrenadorFase[faseId] = entrenador; else delete perfil.notaEntrenadorFase[faseId];
        await this.saveToCloud();
        this.showToast('Notas de la fase guardadas', 'success');
        this.renderGuia();
    }
    openGuiaSesion() {
        const meta = guiaDisciplinaMeta(this._guiaDisciplina);
        const guia = meta && window[meta.varName];
        const fase = guia && (guia.fases || []).find(f => f.id === this._guiaFase);
        if (!meta || !fase) return;
        this._guiaDraft = {
            disciplinaId: meta.id, faseId: fase.id,
            hechos: [], sensacion: null,
            fecha: new Date().toISOString().split('T')[0], rpe: '8', nota: '', notaEntrenador: ''
        };
        this._guiaSesion = true;
        this.renderGuia();
        this.guiaScrollTop();
    }
    toggleGuiaDrill(drillId) {
        if (!this._guiaDraft) return;
        const i = this._guiaDraft.hechos.indexOf(drillId);
        if (i >= 0) this._guiaDraft.hechos.splice(i, 1);
        else this._guiaDraft.hechos.push(drillId);
        this.guiaSyncDraftInputs();
        this.renderGuia();
    }
    setGuiaSensacion(id) {
        if (!this._guiaDraft) return;
        this._guiaDraft.sensacion = this._guiaDraft.sensacion === id ? null : id;
        this.guiaSyncDraftInputs();
        this.renderGuia();
    }
    // Antes de repintar la sesion, recoge lo escrito para no perderlo.
    guiaSyncDraftInputs() {
        if (!this._guiaDraft) return;
        const get = id => document.getElementById(id)?.value;
        if (get('guia-sesion-fecha') !== undefined) this._guiaDraft.fecha = get('guia-sesion-fecha');
        if (get('guia-sesion-rpe') !== undefined) this._guiaDraft.rpe = get('guia-sesion-rpe');
        if (get('guia-sesion-nota') !== undefined) this._guiaDraft.nota = get('guia-sesion-nota');
        if (get('guia-sesion-entrenador') !== undefined) this._guiaDraft.notaEntrenador = get('guia-sesion-entrenador');
    }
    async guardarSesionGuia() {
        const meta = guiaDisciplinaMeta(this._guiaDisciplina);
        const guia = meta && window[meta.varName];
        const fase = guia && (guia.fases || []).find(f => f.id === this._guiaFase);
        if (!meta || !fase || !this._guiaDraft) return;
        this.guiaSyncDraftInputs();
        const d = this._guiaDraft;
        const rpeNum = parseInt(d.rpe, 10);
        if (!d.fecha || isNaN(rpeNum) || rpeNum < 1 || rpeNum > 10) {
            this.showToast('Pon la fecha y un RPE de 1 a 10.', 'error');
            return;
        }
        // Foto del momento: id + nombre + hecho. Si el contenido
        // cambia algun dia, la sesion sigue leyendose igual.
        const drills = (fase.drills || []).map(dr => ({
            id: dr.id, nombre: dr.nombre, hecho: d.hechos.includes(dr.id)
        }));
        const principal = drills.map(dr => dr.nombre + (dr.hecho ? ' ✓' : ' (pendiente)')).join('\n');
        const nota = (d.nota || '').trim();
        const notaEntrenador = (d.notaEntrenador || '').trim();
        const notas = [nota, notaEntrenador ? `Entrenador: ${notaEntrenador}` : ''].filter(Boolean).join('\n');
        const sesion = {
            id: Date.now().toString(),
            fecha: d.fecha,
            disciplina: meta.disciplinaRegistro,
            rpe: String(rpeNum),
            tipo: 'Técnica',
            foco: fase.nombre,
            principal,
            contenido: buildEspContenido({ principal }),
            notas,
            guia: {
                disciplinaId: meta.id,
                faseId: fase.id,
                faseNombre: fase.nombre,
                drills,
                ...(d.sensacion ? { sensacion: d.sensacion } : {}),
                ...(notaEntrenador ? { notaEntrenador } : {})
            }
        };
        this.data.especifico.unshift(sesion);
        await this.saveToCloud();
        this._guiaSesion = false;
        this._guiaDraft = null;
        this.persistNavState();
        this.renderAll();
        this.renderGuia();
        this.showToast(`Sesión técnica de ${fase.nombre} guardada en tu historial`, 'success');
        this.guiaScrollTop();
    }
    // ---- Render de la guia ----
    renderGuia() {
        const root = document.getElementById('guia-root');
        if (!root) return;
        const meta = guiaDisciplinaMeta(this._guiaDisciplina);
        if (!meta) { root.innerHTML = this.guiaDisciplinasHTML(); safeCreateIcons(); return; }
        const guia = window[meta.varName];
        if (!guia) {
            if (this._guiaError === meta.id) {
                root.innerHTML = `
                <div class="solid-card p-6 guia-empty">
                    <button type="button" class="guia-back" onclick="app.guiaBack()"><i data-lucide="chevron-left" class="w-4 h-4"></i> Disciplinas</button>
                    <p class="guia-empty-title">No se pudo cargar la guía de ${escapeHtml(meta.nombreCorto)}.</p>
                    <p class="guia-desc">Revisa la conexión y vuelve a intentarlo. Registrar e Historial siguen funcionando.</p>
                    <button type="button" class="btn-primary guia-btn" onclick="app.reintentarGuia()">Reintentar</button>
                </div>`;
                safeCreateIcons();
                return;
            }
            root.innerHTML = `
            <div class="solid-card p-6 guia-empty">
                <button type="button" class="guia-back" onclick="app.guiaBack()"><i data-lucide="chevron-left" class="w-4 h-4"></i> Disciplinas</button>
                <p class="guia-desc">Cargando la guía de ${escapeHtml(meta.nombreCorto)}…</p>
            </div>`;
            safeCreateIcons();
            loadLazyScript(meta.asset, meta.varName)
                .then(() => { if (this._guiaDisciplina === meta.id) this.renderGuia(); })
                .catch(() => { this._guiaError = meta.id; if (this._guiaDisciplina === meta.id) this.renderGuia(); });
            return;
        }
        this._guiaError = null;
        const fase = this._guiaFase ? (guia.fases || []).find(f => f.id === this._guiaFase) : null;
        if (this._guiaFase && !fase) {
            // Fase guardada que ya no existe en el contenido: lista.
            this._guiaFase = null;
            this._guiaSesion = false;
            this._guiaDraft = null;
            this.persistNavState();
        }
        if (this._guiaSesion && fase && this._guiaDraft) {
            root.innerHTML = this.guiaSesionHTML(meta, guia, fase);
        } else if (fase) {
            root.innerHTML = this.guiaFaseHTML(meta, guia, fase);
            root.querySelectorAll('.guia-gym-ex').forEach(card => this.renderTechnique(card));
        } else {
            root.innerHTML = this.guiaFasesHTML(meta, guia);
        }
        safeCreateIcons();
    }
    reintentarGuia() {
        this._guiaError = null;
        this.renderGuia();
    }
    guiaDisciplinasHTML() {
        const principal = this.guiaDisciplinaPrincipalMeta();
        const card = d => {
            const perfil = this.guiaPerfilDisc(d.id, false);
            return `
            <div class="guia-disc-card">
                <button type="button" class="guia-disc-main" onclick="app.openGuiaDisciplina('${d.id}')">
                    <span class="guia-disc-icon"><i data-lucide="${d.icono}" class="w-5 h-5"></i></span>
                    <span class="guia-grow">
                        <span class="guia-disc-nombre">${escapeHtml(d.nombreCorto)} <span class="guia-nfases">${d.nFases} fases</span></span>
                        <span class="guia-desc">${escapeHtml(d.resumen)}</span>
                        ${perfil.faseEnTrabajo ? `<span class="guia-pill-soft">EN TRABAJO · ${escapeHtml(perfil.faseEnTrabajoNombre || perfil.faseEnTrabajo)}</span>` : ''}
                    </span>
                    <i data-lucide="chevron-right" class="w-5 h-5 guia-chev"></i>
                </button>
                <button type="button" class="guia-elegir-btn" onclick="app.elegirDisciplinaGuia('${d.id}')"><i data-lucide="star" class="w-4 h-4"></i> Elegir como mi disciplina</button>
            </div>`;
        };
        const intro = `
        <div class="guia-intro">
            <h2 class="guia-h1">Guía técnica por disciplina</h2>
            <p class="guia-desc">Fases, claves y ejercicios técnicos de cada prueba, con sus fuentes. Los ejercicios técnicos son lo principal; el gimnasio, el complemento.</p>
        </div>`;
        if (!principal) {
            return `${intro}
            <div class="solid-card guia-choose">
                <span class="guia-pill-soft">SIN DISCIPLINA ELEGIDA</span>
                <h3 class="guia-choose-title">Elige tu disciplina</h3>
                <p class="guia-desc">Todavía no has elegido ninguna. Toca una disciplina para ver su guía, o márcala con «Elegir como mi disciplina» y saldrá destacada aquí como la tuya. Podrás cambiarla cuando quieras.</p>
            </div>
            <h3 class="guia-h2">Todas las disciplinas</h3>
            <div class="guia-disc-list">${GUIA_DISCIPLINAS.map(card).join('')}</div>`;
        }
        const perfilP = this.guiaPerfilDisc(principal.id, false);
        const heroFase = perfilP.faseEnTrabajoNombre || null;
        const otras = GUIA_DISCIPLINAS.filter(d => d.id !== principal.id);
        return `${intro}
        <div class="guia-hero">
            <span class="guia-pill">TU DISCIPLINA</span>
            <h3 class="guia-hero-title">${escapeHtml(principal.nombre)}</h3>
            <p class="guia-hero-sub">${principal.nFases} fases${heroFase ? ` · estás trabajando: ${escapeHtml(heroFase)}` : ' · elige una fase para trabajarla'}</p>
            <button type="button" class="guia-hero-btn" onclick="app.guiaContinuar()">${heroFase ? 'Continuar' : 'Ver las fases'} <i data-lucide="arrow-right" class="w-4 h-4"></i></button>
        </div>
        <h3 class="guia-h2">Otras disciplinas</h3>
        <p class="guia-desc guia-mb">¿Cambias de prueba? Marca otra como tu disciplina y pasará a destacarse arriba. Tus fases en trabajo y notas de cada disciplina se conservan.</p>
        <div class="guia-disc-list">${otras.map(card).join('')}</div>`;
    }
    guiaFuentesHTML(guia) {
        const fuentes = (guia.fuentes || []).map(f => `
            <li><strong>[${escapeHtml(f.id)}]</strong> ${escapeHtml(f.etiqueta)}${f.nota ? ` — ${escapeHtml(f.nota)}` : ''}
            ${f.url ? `<br><a class="guia-fuente-link" href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.url)}</a>` : ''}</li>`).join('');
        const discrepancias = (guia.discrepancias || []).map(d => `<li>${escapeHtml(d)}</li>`).join('');
        return `
        ${discrepancias ? `<details class="guia-details"><summary>Discrepancias y puntos sin respaldo cerrado</summary><ul class="guia-fuentes-list">${discrepancias}</ul></details>` : ''}
        <details class="guia-details"><summary>Fuentes de esta disciplina (${(guia.fuentes || []).length})</summary><ul class="guia-fuentes-list">${fuentes}</ul></details>`;
    }
    guiaFasesHTML(meta, guia) {
        const perfil = this.guiaPerfilDisc(meta.id, false);
        const fases = (guia.fases || []).map(f => {
            const enTrabajo = perfil.faseEnTrabajo === f.id;
            return `
            <button type="button" class="guia-fase-card${enTrabajo ? ' guia-fase-work' : ''}" onclick="app.openGuiaFase('${f.id}')">
                <span class="guia-num${enTrabajo ? ' guia-num-work' : ''}">${f.orden}</span>
                <span class="guia-grow">
                    <span class="guia-disc-nombre">${escapeHtml(f.nombre)}${enTrabajo ? ' <span class="guia-pill-soft">EN TRABAJO</span>' : ''}</span>
                    <span class="guia-desc">${escapeHtml(f.resumen || '')}</span>
                </span>
                <i data-lucide="chevron-right" class="w-5 h-5 guia-chev"></i>
            </button>`;
        }).join('');
        return `
        <button type="button" class="guia-back" onclick="app.guiaBack()"><i data-lucide="chevron-left" class="w-4 h-4"></i> Disciplinas</button>
        <h2 class="guia-h1">${escapeHtml(meta.nombreCorto)}</h2>
        <p class="guia-desc">Las fases, en orden. Toca una para ver la técnica y los ejercicios.</p>
        ${this.guiaDisciplinaPrincipalMeta()?.id === meta.id
            ? '<span class="guia-pill-soft">TU DISCIPLINA</span>'
            : `<button type="button" class="guia-btn2 guia-elegir-disc" onclick="app.elegirDisciplinaGuia('${meta.id}')"><i data-lucide="star" class="w-4 h-4"></i> Elegir como mi disciplina</button>`}
        <div class="guia-disc-list guia-mt">${fases}</div>
        ${this.guiaFuentesHTML(guia)}`;
    }
    guiaFaseHTML(meta, guia, fase) {
        const perfil = this.guiaPerfilDisc(meta.id, false);
        const enTrabajo = perfil.faseEnTrabajo === fase.id;
        const fuentePorId = {};
        (guia.fuentes || []).forEach(f => { fuentePorId[f.id] = f; });
        const cita = ids => {
            const nombres = [...new Set((ids || []).map(id => guiaFuenteCorta(fuentePorId[id])).filter(Boolean))];
            return nombres.length ? `<p class="guia-src">Fuente: ${escapeHtml(nombres.join(' · '))}</p>` : '';
        };
        const claves = (fase.claves || []).map(c => `
            <div class="guia-key"><span class="guia-tick"><i data-lucide="check" class="w-4 h-4"></i></span><span>${escapeHtml(c)}</span></div>`).join('');
        const drills = (fase.drills || []).map(dr => `
            <div class="guia-drill">
                <div class="guia-drill-head">
                    <span class="guia-drill-nombre">${escapeHtml(dr.nombre)}</span>
                    ${dr.dosis ? `<span class="guia-tag">${escapeHtml(dr.dosis)}</span>` : ''}
                </div>
                ${dr.nombreOriginal ? `<p class="guia-drill-orig">${escapeHtml(dr.nombreOriginal)}</p>` : ''}
                <p class="guia-drill-desc">${escapeHtml(dr.descripcion)}</p>
                ${dr.objetivo ? `<p class="guia-drill-obj"><strong>Objetivo:</strong> ${escapeHtml(dr.objetivo)}</p>` : ''}
                ${cita(dr.fuentes)}
            </div>`).join('');
        const gimnasio = (fase.gimnasio || []).map(g => {
            const nombre = g.ejercicio;
            const tieneTecnica = !!techniquePatternForExercise(nombre);
            const nota = EXERCISE_NOTES[nombre] || '';
            return `
            <div class="guia-gym-ex" data-exercise="${escapeHtml(nombre)}">
                <div class="guia-gym-head">
                    <span class="guia-grow">
                        <span class="guia-gym-nombre">${escapeHtml(nombre)}</span>
                        <span class="guia-desc">${escapeHtml(EXERCISE_GROUP_MAP[nombre] || '')}${g.porque ? ` · ${escapeHtml(g.porque)}` : ''}</span>
                    </span>
                    ${tieneTecnica ? `<button type="button" onclick="app.toggleTechnique(this.closest('.guia-gym-ex'))" class="gym-technique-btn guia-tecnica-btn" aria-expanded="false"><i data-lucide="play" class="w-3.5 h-3.5"></i> Técnica</button>` : '<span class="guia-tag guia-tag-grey">Sin vídeo todavía</span>'}
                </div>
                ${!tieneTecnica && nota ? `<p class="guia-gym-nota">${escapeHtml(nota)}</p>` : ''}
                ${tieneTecnica ? '<div class="gym-technique hidden"></div>' : ''}
            </div>`;
        }).join('');
        const notaPropia = (perfil.notasFase && perfil.notasFase[fase.id]) || '';
        const notaEntrenador = (perfil.notaEntrenadorFase && perfil.notaEntrenadorFase[fase.id]) || '';
        return `
        <button type="button" class="guia-back" onclick="app.guiaBack()"><i data-lucide="chevron-left" class="w-4 h-4"></i> ${escapeHtml(meta.nombreCorto)} · Fase ${fase.orden} de ${(guia.fases || []).length}</button>
        <h2 class="guia-h1">${escapeHtml(fase.nombre)}</h2>
        ${enTrabajo ? '<span class="guia-pill-soft">EN TRABAJO</span>' : ''}
        <h3 class="guia-h2">Qué es</h3>
        <p class="guia-texto">${escapeHtml(fase.queEs)}</p>
        ${cita(fase.fuentes)}
        <h3 class="guia-h2">Claves</h3>
        <div class="solid-card guia-card">${claves}</div>
        ${fase.errorTipico ? `<div class="guia-warn"><strong>Error típico:</strong> ${escapeHtml(fase.errorTipico)}</div>` : ''}
        <h3 class="guia-h2">Ejercicios técnicos <span class="guia-sectag">LO PRINCIPAL</span></h3>
        ${drills}
        <p class="guia-src">Series y repeticiones solo donde la fuente las da; el resto lo marca tu entrenador.</p>
        <h3 class="guia-h2">Gimnasio <span class="guia-sectag guia-sectag-grey">COMPLEMENTO</span></h3>
        <div class="solid-card guia-card">${gimnasio || '<p class="guia-desc">Sin complemento de gimnasio con respaldo para esta fase: se entrena en la pista.</p>'}</div>
        <p class="guia-src">Enlace propuesto por el grupo muscular que trabaja la fase; ninguna fuente prescribe estos ejercicios ni cargas concretas.</p>
        <h3 class="guia-h2">Tus notas de esta fase</h3>
        <div class="solid-card guia-card">
            <label class="guia-label" for="guia-nota-propia">Nota propia</label>
            <textarea id="guia-nota-propia" rows="2" class="guia-input" placeholder="Lo que te funciona, lo que te cuesta…">${escapeHtml(notaPropia)}</textarea>
            <label class="guia-label" for="guia-nota-entrenador">Nota de tu entrenador</label>
            <textarea id="guia-nota-entrenador" rows="2" class="guia-input" placeholder="Lo que te ha dicho tu entrenador…">${escapeHtml(notaEntrenador)}</textarea>
            <button type="button" class="guia-btn2" onclick="app.guardarNotasFase()">Guardar notas</button>
        </div>
        <button type="button" class="btn-primary guia-btn" onclick="app.openGuiaSesion()">Registrar sesión técnica</button>
        <button type="button" class="guia-btn2" onclick="app.marcarFaseEnTrabajo('${fase.id}', '${escapeHtml(fase.nombre).replace(/'/g, "\\'")}')">${enTrabajo ? 'Quitar de «en trabajo»' : 'Marcar como fase en trabajo'}</button>
        ${this.guiaFuentesHTML(guia)}`;
    }
    guiaSesionHTML(meta, guia, fase) {
        const d = this._guiaDraft;
        const drills = (fase.drills || []).map(dr => {
            const hecho = d.hechos.includes(dr.id);
            return `
            <button type="button" class="guia-check-row" onclick="app.toggleGuiaDrill('${dr.id}')" aria-pressed="${hecho}">
                <span class="guia-check${hecho ? ' guia-check-on' : ''}">${hecho ? '<i data-lucide="check" class="w-4 h-4"></i>' : ''}</span>
                <span class="guia-grow">
                    <span class="guia-gym-nombre">${escapeHtml(dr.nombre)}</span>
                    <span class="guia-desc">${hecho ? 'Hecho' : 'Pendiente'}${dr.dosis ? ` · ${escapeHtml(dr.dosis)}` : ''}</span>
                </span>
            </button>`;
        }).join('');
        const sensaciones = GUIA_SENSACIONES.map(s => `
            <button type="button" class="guia-seg-btn${d.sensacion === s.id ? ' guia-seg-on' : ''}" onclick="app.setGuiaSensacion('${s.id}')" aria-pressed="${d.sensacion === s.id}">${s.etiqueta}</button>`).join('');
        return `
        <button type="button" class="guia-back" onclick="app.guiaBack()"><i data-lucide="chevron-left" class="w-4 h-4"></i> ${escapeHtml(fase.nombre)}</button>
        <h2 class="guia-h1">Sesión técnica</h2>
        <p class="guia-desc">${escapeHtml(meta.nombreCorto)} · ${escapeHtml(fase.nombre)}. Marca lo que has hecho hoy.</p>
        <h3 class="guia-h2">Ejercicios de hoy</h3>
        <div class="solid-card guia-card">${drills}</div>
        <h3 class="guia-h2">Cómo ha ido</h3>
        <div class="guia-seg">${sensaciones}</div>
        <div class="solid-card guia-card guia-mt">
            <div class="guia-grid2">
                <div>
                    <label class="guia-label" for="guia-sesion-fecha">Fecha</label>
                    <input type="date" id="guia-sesion-fecha" class="guia-input" value="${escapeHtml(d.fecha || '')}">
                </div>
                <div>
                    <label class="guia-label" for="guia-sesion-rpe">RPE (1-10)</label>
                    <input type="number" id="guia-sesion-rpe" min="1" max="10" class="guia-input" value="${escapeHtml(d.rpe || '8')}">
                </div>
            </div>
            <label class="guia-label" for="guia-sesion-nota">Nota</label>
            <textarea id="guia-sesion-nota" rows="2" class="guia-input" placeholder="Cómo ha salido, qué has notado…">${escapeHtml(d.nota || '')}</textarea>
            <label class="guia-label" for="guia-sesion-entrenador">Nota del entrenador</label>
            <textarea id="guia-sesion-entrenador" rows="2" class="guia-input" placeholder="Lo que te ha corregido hoy…">${escapeHtml(d.notaEntrenador || '')}</textarea>
        </div>
        <button type="button" class="btn-primary guia-btn" onclick="app.guardarSesionGuia()">Guardar sesión</button>
        <p class="guia-src guia-center">Queda en tu historial de trabajo específico, ligada a esta fase.</p>`;
    }

    setTestType(type) {
        this.activeTestType = type;
        if(type === 'gimnasio') {
            document.getElementById('form-test-gym')?.classList.remove('hidden');
            document.getElementById('form-test-lanz')?.classList.add('hidden');
            document.getElementById('btn-tipo-gym').className = "px-5 py-1.5 min-h-[44px] rounded-md text-xs font-bold transition bg-amber-500 text-black";
            document.getElementById('btn-tipo-lanz').className = "px-5 py-1.5 min-h-[44px] rounded-md text-xs font-bold transition text-zinc-400 hover:text-white";
        } else {
            document.getElementById('form-test-gym')?.classList.add('hidden');
            document.getElementById('form-test-lanz')?.classList.remove('hidden');
            document.getElementById('btn-tipo-gym').className = "px-5 py-1.5 min-h-[44px] rounded-md text-xs font-bold transition text-zinc-400 hover:text-white";
            document.getElementById('btn-tipo-lanz').className = "px-5 py-1.5 min-h-[44px] rounded-md text-xs font-bold transition bg-amber-500 text-black";
        }
    }

    // RONDA 4.1 (P1-8): crear ejercicio con modal (formulario con select
    // de grupo muscular y botones de 48 px) en vez de prompt() nativos.
    // RONDA 4.3: editar 1RM, cambiar nombre, guardar rutina y confirmar
    // eliminar/restaurar ya usan modales propios (showConfirm).
    openNewExerciseModal() {
        this.closeExercisePicker();
        const modal = document.getElementById('new-exercise-modal');
        if (!modal) return;
        const nameEl = document.getElementById('new-exercise-name');
        if (nameEl) nameEl.value = '';
        modal.classList.remove('hidden');
        setTimeout(() => nameEl?.focus(), 50);
    }
    closeNewExerciseModal() {
        document.getElementById('new-exercise-modal')?.classList.add('hidden');
    }
    async submitNewExercise() {
        const nameEl = document.getElementById('new-exercise-name');
        const groupEl = document.getElementById('new-exercise-group');
        const limpio = (nameEl?.value || '').trim();
        if (!limpio) { this.showToast('Escribe el nombre del ejercicio.', 'error'); return; }
        if (this.data.ejerciciosCatalogo.includes(limpio)) {
            this.showToast('Ese ejercicio ya existe.', 'error');
            return;
        }
        const grupo = groupEl?.value || '';
        if (grupo && GROUP_ORDER.includes(grupo)) {
            this._customGroups[limpio] = grupo;
            try { localStorage.setItem(EXERCISE_GROUPS_KEY, JSON.stringify(this._customGroups)); } catch (e) {}
        }
        this.data.ejerciciosCatalogo.push(limpio);
        await this.saveToCloud();
        this.closeNewExerciseModal();
        this.renderAll();
        this.showToast(`Ejercicio "${limpio}" añadido`, 'success');
    }
    crearNuevoEjercicio() { this.openNewExerciseModal(); }

    // ==========================================
    // RONDA 4.3: modales propios (sustituyen prompt()/confirm()).
    // ==========================================
    showConfirm({ title = '¿Seguro?', message = '', confirmText = 'Confirmar', danger = false } = {}) {
        return new Promise((resolve) => {
            this._confirmResolve = resolve;
            const t = document.getElementById('confirm-title');
            const m = document.getElementById('confirm-message');
            const b = document.getElementById('confirm-confirm-btn');
            if (t) t.textContent = title;
            if (m) m.textContent = message;
            if (b) {
                b.textContent = confirmText;
                b.className = danger
                    ? 'flex-1 py-2.5 px-4 min-h-[48px] bg-red-500 hover:bg-red-400 text-white text-xs font-black rounded-xl transition'
                    : 'flex-1 py-2.5 px-4 min-h-[48px] bg-amber-500 hover:bg-amber-400 text-black text-xs font-black rounded-xl transition';
            }
            document.getElementById('confirm-modal')?.classList.remove('hidden');
            setTimeout(() => b?.focus(), 50);
        });
    }
    closeConfirm(result) {
        document.getElementById('confirm-modal')?.classList.add('hidden');
        const r = this._confirmResolve;
        this._confirmResolve = null;
        if (r) r(result);
    }

    // --- Editar 1RM manual (modal; antes prompt()) ---
    openRmModal(ej) {
        this._rmModalExercise = ej;
        const cur = this.getBest1RMForExercise(ej);
        const nameEl = document.getElementById('rm-modal-exercise');
        const valEl = document.getElementById('rm-value');
        const clearBtn = document.getElementById('rm-clear-btn');
        if (nameEl) nameEl.textContent = ej;
        if (valEl) valEl.value = cur > 0 ? cur : '';
        if (clearBtn) clearBtn.classList.toggle('hidden', !(this.data.rmManual && this.data.rmManual[ej] > 0));
        document.getElementById('rm-modal')?.classList.remove('hidden');
        setTimeout(() => valEl?.focus(), 50);
    }
    closeRmModal() {
        document.getElementById('rm-modal')?.classList.add('hidden');
        this._rmModalExercise = null;
    }
    async submitRmModal() {
        const ej = this._rmModalExercise;
        if (!ej) return;
        const v = parseFloat(document.getElementById('rm-value')?.value);
        if (isNaN(v) || v <= 0) { this.showToast('Introduce un 1RM válido en kg.', 'error'); return; }
        if (!this.data.rmManual) this.data.rmManual = {};
        // RONDA 4.3: el 1RM manual queda guardado en rmManual y es el suelo
        // de recomputeRmBaseFor: ya no se pierde al borrar/editar sesiones.
        this.data.rmManual[ej] = v;
        this.data.rmBase[ej] = v;
        await this.saveToCloud();
        this.closeRmModal();
        this.renderAll();
        this.showToast(`1RM manual de ${ej}: ${v} kg`, 'success');
    }
    async clearManualRm() {
        const ej = this._rmModalExercise;
        if (!ej) return;
        if (this.data.rmManual) delete this.data.rmManual[ej];
        this.recomputeRmBaseFor([ej]);
        await this.saveToCloud();
        this.closeRmModal();
        this.renderAll();
        this.showToast(`1RM manual de ${ej} eliminado; se recalcula desde tus series y tests`, 'info');
    }
    async editarRM(ej) { this.openRmModal(ej); }

    // --- Cambiar nombre de usuario (modal; antes prompt()) ---
    openUsernameModal() {
        if (!this.currentUser) return;
        const valEl = document.getElementById('username-value');
        if (valEl) valEl.value = this.data.userName || '';
        document.getElementById('username-modal')?.classList.remove('hidden');
        setTimeout(() => valEl?.focus(), 50);
    }
    closeUsernameModal() { document.getElementById('username-modal')?.classList.add('hidden'); }
    async submitUsernameModal() {
        const nuevo = (document.getElementById('username-value')?.value || '').trim();
        if (!nuevo) { this.showToast('Escribe un nombre.', 'error'); return; }
        this.data.userName = nuevo;
        await this.saveToCloud();
        const disp = document.getElementById('user-email-display');
        if (disp) disp.textContent = this.data.userName;
        this.closeUsernameModal();
        this.showToast('Nombre de usuario actualizado', 'success');
        if (!document.getElementById('tab-ranking')?.classList.contains('hidden')) this.renderRankingTable();
        if (!document.getElementById('tab-gimnasio')?.classList.contains('hidden')) this.renderGymTopGlobal();
    }
    async cambiarUsername() { this.openUsernameModal(); }

    // --- Guardar rutina (modal; antes prompt()) ---
    openRoutineModal() {
        const valEl = document.getElementById('routine-name');
        if (valEl) valEl.value = (document.getElementById('gym-nombre')?.value || '').trim();
        document.getElementById('routine-modal')?.classList.remove('hidden');
        setTimeout(() => valEl?.focus(), 50);
    }
    closeRoutineModal() { document.getElementById('routine-modal')?.classList.add('hidden'); }
    async submitRoutineModal() {
        const nombre = (document.getElementById('routine-name')?.value || '').trim();
        if (!nombre) { this.showToast('Escribe un nombre para la rutina.', 'error'); return; }
        const ejercicios = [];
        document.querySelectorAll('#gym-ejercicios-container .gym-ex-card').forEach(card => {
            const ejNombre = card.querySelector('.gym-ej-nombre').value;
            const rest = card.querySelector('.gym-ex-rest')?.value || '90';
            const tipo = this.cardExerciseType(card);
            const numRows = card.querySelectorAll('.serie-row').length || 3;
            ejercicios.push({
                ejercicio: ejNombre,
                rest,
                tipo,
                series: Array.from({ length: numRows }, () => tipo === 'tiempo' ? { tiempoSeg: '' } : { kg: '', reps: '' })
            });
        });
        if (ejercicios.length === 0) { this.showToast('Añade al menos un ejercicio.', 'error'); return; }
        if (!this.data.customRoutines) this.data.customRoutines = [];
        this.data.customRoutines.push({ nombre, ejercicios });
        await this.saveToCloud();
        this.closeRoutineModal();
        this.renderCustomRoutinesDropdown();
        this.showToast(`Plantilla "${nombre}" guardada`, 'success');
    }

    // RONDA 4.1: picker de ejercicios en hoja inferior (bottom-sheet).
    // Escribe en el MISMO estado que el <select> (oculto): cambia su valor
    // y llama a onGymExerciseChange(), asi rangos, series previas, PRs y
    // guardado funcionan igual. En test-gym escribe en su <select>.
    // RONDA 4.12: añadir ejercicio desde el boton del final del entreno:
    // abre el selector a pantalla completa y al elegir se crea la
    // tarjeta nueva al final y se baja hasta ella.
    addExerciseFromPicker() {
        this.openExercisePicker('add');
    }
    openExercisePicker(target) {
        let kind = 'card', card = null, selectId = null;
        if (target === 'add') { kind = 'add'; }
        else if (typeof target === 'string') { kind = 'select'; selectId = target; }
        else if (target && target.classList && target.classList.contains('gym-ex-card')) { card = target; }
        else if (target && target.closest) { card = target.closest('.gym-ex-card'); }
        if (kind === 'card' && !card) return;
        this._pickerTarget = { kind, card, selectId };
        const sheet = document.getElementById('exercise-picker-sheet');
        if (!sheet) return;
        const title = document.getElementById('exercise-picker-title');
        if (title) title.textContent = kind === 'add' ? 'Añadir ejercicio' : 'Elegir ejercicio';
        const search = document.getElementById('exercise-picker-search');
        if (search) search.value = '';
        this.renderExercisePickerList('');
        sheet.classList.remove('hidden');
        document.body.classList.add('picker-abierto');
        safeCreateIcons();
        // Boton atras del movil: cierra el selector, no sale de la app
        // ni toca el entreno ni el descanso en curso.
        try { history.pushState({ picker: true }, ''); } catch (e) {}
        if (!this._pickerPopstate) {
            this._pickerPopstate = () => {
                const sh = document.getElementById('exercise-picker-sheet');
                if (sh && !sh.classList.contains('hidden')) this.closeExercisePicker(true);
            };
            window.addEventListener('popstate', this._pickerPopstate);
        }
        setTimeout(() => search?.focus(), 50);
    }
    closeExercisePicker(fromPopstate = false) {
        const sheet = document.getElementById('exercise-picker-sheet');
        const wasOpen = sheet && !sheet.classList.contains('hidden');
        sheet?.classList.add('hidden');
        document.body.classList.remove('picker-abierto');
        this._pickerTarget = null;
        if (wasOpen && !fromPopstate) { try { history.back(); } catch (e) {} }
    }
    renderExercisePickerList(query = '') {
        const listEl = document.getElementById('exercise-picker-list');
        if (!listEl) return;
        const names = filterExercises(this.data.ejerciciosCatalogo, query);
        this._pickerNames = names;
        const groups = groupExercises(names, this._customGroups);
        if (!names.length) {
            listEl.innerHTML = this.emptyStateHTML('Nada coincide con esa búsqueda.', 'Limpiar búsqueda', "document.getElementById('exercise-picker-search').value=''; app.renderExercisePickerList('')", 'search-x', 'Sin resultados');
            safeCreateIcons();
            return;
        }
        listEl.innerHTML = groups.map(({ group, items }) => `
            <p class="picker-group-title">${escapeHtml(group)}</p>
            ${items.map(name => {
                const idx = names.indexOf(name);
                return `<button type="button" class="picker-row" onclick="app.pickExercise(${idx})">
                    <span class="picker-row-text">
                        <span class="picker-row-name">${escapeHtml(name)}</span>
                        ${EXERCISE_NOTES[name] ? `<span class="picker-row-note">${escapeHtml(EXERCISE_NOTES[name])}</span>` : ''}
                    </span>
                    <span class="picker-row-plus" aria-hidden="true">+</span>
                </button>`;
            }).join('')}
        `).join('');
    }
    pickExercise(idx) {
        const name = this._pickerNames[idx];
        const target = this._pickerTarget;
        if (!name || !target) return;
        if (target.kind === 'card' && target.card) {
            const sel = target.card.querySelector('.gym-ej-nombre');
            if (sel) {
                if (!this.data.ejerciciosCatalogo.includes(name)) this.data.ejerciciosCatalogo.push(name);
                sel.innerHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, name, '', this._customGroups);
                sel.value = name;
                this.onGymExerciseChange(sel);
            }
        } else if (target.kind === 'add') {
            this.closeExercisePicker();
            this.agregarEjercicioGym(name);
            // RONDA 4.33: el ejercicio nuevo es su propia subpagina y
            // se salta directo a ella (antes: scroll hasta la tarjeta).
            const cards = document.querySelectorAll('#gym-ejercicios-container .gym-ex-card');
            this.goWoPage(cards.length - 1);
            return;
        } else if (target.kind === 'select' && target.selectId) {
            const sel = document.getElementById(target.selectId);
            if (sel) {
                sel.innerHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, name, '', this._customGroups);
                sel.value = name;
            }
        }
        this.closeExercisePicker();
    }

    renderCatalogoDropdowns() {
        // RONDA 2: opciones agrupadas por parte del cuerpo.
        const optionsHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, '', '', this._customGroups);
        
        const calcSelect = document.getElementById('calc-ejercicio-select');
        if(calcSelect) calcSelect.innerHTML = optionsHTML;

        const testSelect = document.getElementById('test-gym-ejercicio');
        if(testSelect) testSelect.innerHTML = optionsHTML;

        document.querySelectorAll('.gym-ej-nombre').forEach(sel => {
            const current = sel.value;
            const search = sel.closest('.gym-ex-card')?.querySelector('.gym-ej-search')?.value || '';
            sel.innerHTML = exerciseOptionsHTML(this.data.ejerciciosCatalogo, current, search, this._customGroups);
            if(this.data.ejerciciosCatalogo.includes(current)) sel.value = current;
        });

        this.actualizarCalculadoraSlider();
    }

    updateCompeticionForm() {
        const discEl = document.getElementById('comp-disciplina');
        if (!discEl) return;
        const disc = discEl.value;
        const conViento = ['100m', '200m', '100m vallas', '110m vallas', 'Longitud', 'Triple Salto'];
        const conIntentos = ['Longitud', 'Triple Salto', 'Peso', 'Disco', 'Jabalina', 'Martillo'];
        const conProgresion = ['Altura', 'Pertiga'];
        const esCombinada = ['Decatlon', 'Heptatlon', 'Pentatlon'];

        document.getElementById('container-viento')?.classList.toggle('hidden', !conViento.includes(disc));
        document.getElementById('container-intentos')?.classList.toggle('hidden', !conIntentos.includes(disc));
        document.getElementById('container-progresion')?.classList.toggle('hidden', !conProgresion.includes(disc));
        document.getElementById('container-combinadas')?.classList.toggle('hidden', !esCombinada.includes(disc));

        if(esCombinada.includes(disc)) {
            const container = document.getElementById('inputs-combinadas-grid');
            if (!container) return;
            let pruebas = [];
            if(disc === 'Decatlon') pruebas = ['100m', 'Longitud', 'Peso', 'Altura', '400m', '110m vallas', 'Disco', 'Pértiga', 'Jabalina', '1500m'];
            else if(disc === 'Heptatlon') pruebas = ['100m vallas', 'Altura', 'Peso', '200m', 'Longitud', 'Jabalina', '800m'];
            else if(disc === 'Pentatlon') pruebas = ['60m vallas', 'Altura', 'Peso', 'Longitud', '800m'];

            container.innerHTML = pruebas.map(p => `
                <div>
                    <label class="block text-[10px] uppercase font-bold text-zinc-400 mb-1 truncate">${p}</label>
                    <input type="text" data-prueba="${p}" class="input-combinada w-full px-2 py-1.5 text-sm bg-[#0b0b0c] border border-zinc-700 rounded-md">
                </div>
            `).join('');
        }
    }


    // RONDA 4.1 (P1-10): si un grafico no tiene datos, no se crea el
    // chart: se muestra un estado vacio y se oculta el canvas (se
    // restaura al volver a haber datos).
    setChartEmpty(canvas, show, msg) {
        if (!canvas) return;
        const wrap = canvas.parentElement;
        if (!wrap) return;
        let div = wrap.querySelector(':scope > .chart-empty-state');
        if (show) {
            canvas.style.display = 'none';
            if (!div) { div = document.createElement('div'); div.className = 'chart-empty-state'; wrap.appendChild(div); }
            div.innerHTML = this.emptyStateHTML(msg, null, null, 'bar-chart-3', 'Sin datos todavía');
        } else {
            canvas.style.display = '';
            if (div) div.remove();
        }
    }

    // ==========================================
    // MEJORA-V2: filtros, edicion, copia de seguridad y resumen semanal.
    // Todo esto es solo memoria/render: no añade campos a Firestore.
    // ==========================================
    isChartVisible(el) { return !!(el && el.offsetParent !== null); }

    computePBs() {
        const pbs = {};
        this.data.competiciones.forEach(c => { if(!pbs[c.disciplina] || parseFloat(c.resultado) > parseFloat(pbs[c.disciplina])) pbs[c.disciplina] = c.resultado; });
        this.data.tests.forEach(t => { if(t.tipo === 'lanzamientos') { if(!pbs[t.subtipo] || t.resultado > parseFloat(pbs[t.subtipo])) pbs[t.subtipo] = t.resultado; } });
        return pbs;
    }

    filterItems(arr, query, fields) {
        const q = (query || '').trim().toLowerCase();
        if (!q) return arr || [];
        return (arr || []).filter(item => fields.some(f => {
            const v = item[f];
            if (Array.isArray(v)) return v.some(x => String(x?.ejercicio ?? x ?? '').toLowerCase().includes(q));
            return String(v ?? '').toLowerCase().includes(q);
        }));
    }

    // RONDA 4.1 (P1-10): icono Lucide 32px, titulo + texto + CTA.
    emptyStateHTML(text, ctaLabel, ctaOnclick, icon = 'inbox', title = 'Nada por aquí aún') {
        return `<div class="text-center py-8 px-4">
            <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--line)] flex items-center justify-center text-[var(--ink-3)]">
                <i data-lucide="${icon}" class="w-8 h-8"></i>
            </div>
            <p class="text-sm font-bold">${escapeHtml(title)}</p>
            <p class="text-sm text-zinc-400 mt-1">${escapeHtml(text)}</p>
            ${ctaLabel && ctaOnclick ? `<button type="button" onclick="${ctaOnclick}" class="mt-4 px-4 py-2.5 min-h-[48px] bg-amber-500 hover:bg-amber-400 text-black text-xs font-black rounded-lg transition">${escapeHtml(ctaLabel)}</button>` : ''}
        </div>`;
    }

    setFilter(type, value) {
        // MEJORA-V2: filtra solo la lista afectada (no renderAll, para no
        // recrear graficos ni perder el foco del buscador al teclear).
        this.filters[type] = value;
        if (type === 'especifico') this.renderEspecificoList();
        else if (type === 'gym') this.renderGymList();
        else if (type === 'tests') this.renderTestsList();
        else if (type === 'competiciones') this.renderCompeticionesList();
        else if (type === 'dashboard') this.renderPBSummary(this.computePBs());
    }

    renderWeeklySummary() {
        const el = document.getElementById('dash-weekly-summary');
        if (!el) return;
        const DAY = 86400000;
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const weekStart = new Date(today.getTime() - 6 * DAY);
        const prevStart = new Date(today.getTime() - 13 * DAY);
        const tomorrow = new Date(today.getTime() + DAY);
        const inRange = (fecha, s, e) => {
            if (!fecha) return false;
            const d = new Date(fecha + 'T00:00:00');
            return !isNaN(d) && d >= s && d < e;
        };
        const countIn = (arr, s, e) => (arr || []).filter(i => inRange(i.fecha, s, e)).length;
        const gymVol = (arr, s, e) => (arr || []).filter(i => inRange(i.fecha, s, e)).reduce((acc, ses) =>
            acc + (ses.volumenTotal || (ses.ejercicios || []).reduce((x, ej) =>
                x + (ej.series || []).reduce((y, ser) => y + (ser.kg || 0) * (ser.reps || 0), 0), 0)), 0);
        const activeDays = (s, e) => {
            const days = new Set();
            [this.data.gym, this.data.especifico, this.data.tests, this.data.competiciones].forEach(arr =>
                (arr || []).forEach(i => { if (inRange(i.fecha, s, e)) days.add(i.fecha); }));
            return days.size;
        };
        const g = countIn(this.data.gym, weekStart, tomorrow);
        const esp = countIn(this.data.especifico, weekStart, tomorrow);
        const tst = countIn(this.data.tests, weekStart, tomorrow);
        const cmp = countIn(this.data.competiciones, weekStart, tomorrow);
        const total = g + esp + tst + cmp;
        // RONDA 4.1 (donut semanal): lo que mide es % de DIAS ACTIVOS de
        // la semana (maximo 7: la semana misma, sin objetivo inventado).
        // Se reutilizan los datos de este resumen, sin campos nuevos.
        const daysActive = activeDays(weekStart, tomorrow);
        const donutPct = Math.round((daysActive / 7) * 100);
        const donutC = 2 * Math.PI * 54;
        const donutLen = (donutPct / 100) * donutC;
        const prev = countIn(this.data.gym, prevStart, weekStart) + countIn(this.data.especifico, prevStart, weekStart)
            + countIn(this.data.tests, prevStart, weekStart) + countIn(this.data.competiciones, prevStart, weekStart);
        const diff = total - prev;
        const diffTxt = diff > 0 ? `▲ ${diff} más que la semana anterior` : diff < 0 ? `▼ ${Math.abs(diff)} menos que la semana anterior` : 'Igual que la semana anterior';
        const vol = gymVol(this.data.gym, weekStart, tomorrow);
        el.innerHTML = `
            <div class="flex items-center gap-4 mb-4">
                <div class="weekly-donut shrink-0" role="img" aria-label="Días activos esta semana: ${daysActive} de 7 (${donutPct} %)">
                    <svg width="132" height="132" viewBox="0 0 132 132">
                        <circle cx="66" cy="66" r="54" fill="none" stroke="var(--line)" stroke-width="12" />
                        <circle cx="66" cy="66" r="54" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round"
                            stroke-dasharray="${donutLen} ${donutC}" transform="rotate(-90 66 66)" />
                    </svg>
                    <div class="weekly-donut-center"><span class="weekly-donut-num">${daysActive}/7</span><span class="weekly-donut-lbl">días activos</span></div>
                </div>
                <div>
                    <p class="text-sm font-bold">Objetivo semanal: días activos</p>
                    <p class="text-xs text-zinc-400 mt-1">Has entrenado ${daysActive} de los 7 días de esta semana (${donutPct} %). El círculo mide días con al menos una sesión (gimnasio, específico, test o competición); el máximo es la semana misma, no hay un objetivo inventado.</p>
                </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div class="bg-[#0e0e12] p-3 rounded-xl border border-zinc-800"><span class="block text-[10px] uppercase font-bold text-zinc-500">Sesiones</span><span class="text-2xl font-black text-white">${total}</span><span class="block text-[10px] text-zinc-500">${diffTxt}</span></div>
                <div class="bg-[#0e0e12] p-3 rounded-xl border border-zinc-800"><span class="block text-[10px] uppercase font-bold text-zinc-500">Gym / Específico</span><span class="text-2xl font-black text-emerald-400">${g} / ${esp}</span><span class="block text-[10px] text-zinc-500">Tests ${tst} · Comp. ${cmp}</span></div>
                <div class="bg-[#0e0e12] p-3 rounded-xl border border-zinc-800"><span class="block text-[10px] uppercase font-bold text-zinc-500">Volumen gym</span><span class="text-2xl font-black text-amber-400">${Math.round(vol).toLocaleString()} kg</span><span class="block text-[10px] text-zinc-500">últimos 7 días</span></div>
                <div class="bg-[#0e0e12] p-3 rounded-xl border border-zinc-800"><span class="block text-[10px] uppercase font-bold text-zinc-500">Días activos</span><span class="text-2xl font-black text-white">${daysActive} / 7</span><span class="block text-[10px] text-zinc-500">esta semana</span></div>
            </div>`;
    }

    // ---- Edicion de registros (reutiliza los formularios existentes) ----
    markEditing(formId) {
        const form = document.getElementById(formId);
        if (!form) return;
        const btn = form.querySelector('button[type="submit"]');
        if (btn) {
            if (!btn.dataset.origText) btn.dataset.origText = btn.textContent;
            btn.textContent = '💾 Guardar cambios';
        }
        if (!document.getElementById('btn-cancel-edit') && btn) {
            const cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.id = 'btn-cancel-edit';
            cancel.className = 'px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-sm font-bold rounded-lg border border-zinc-700 transition';
            cancel.textContent = 'Cancelar edición';
            cancel.onclick = () => this.cancelEdit();
            btn.after(cancel);
        }
    }

    clearEditUI() {
        document.querySelectorAll('form button[type="submit"]').forEach(b => {
            if (b.dataset.origText) { b.textContent = b.dataset.origText; delete b.dataset.origText; }
        });
        document.getElementById('btn-cancel-edit')?.remove();
        this.editing = { type: null, id: null };
    }

    cancelEdit() {
        const wasGym = this.editing.type === 'gym';
        this._editingGymDuration = null;
        this.clearEditUI();
        const today = new Date().toISOString().split('T')[0];
        ['form-especifico', 'form-test-gym', 'form-test-lanz', 'form-competicion'].forEach(fid => document.getElementById(fid)?.reset());
        ['esp-fecha', 'gym-fecha', 'test-gym-fecha', 'test-lanz-fecha', 'comp-fecha'].forEach(id => { const el = document.getElementById(id); if (el) el.value = today; });
        document.querySelectorAll('.test-lanz-val').forEach(i => i.value = '');
        if (wasGym) {
            this.stopSessionClock(); this.stopRestTimer(); this.isWorkoutActive = false;
            this.resetGymFormToDefault();
            document.getElementById('gym-active-workspace')?.classList.add('hidden');
            document.getElementById('gym-preworkout-launcher')?.classList.remove('hidden');
            this._woPage = 0;
            this._woMinimized = false;
            this.renderWoPager();
        }
        this.updateCompeticionForm();
        this.showToast('Edición cancelada', 'info');
    }

    editItem(type, id) {
        const item = (this.data[type] || []).find(x => x.id === id);
        if (!item) return;
        // RONDA 4.1 (bug 6): si hay un entreno en curso, se guarda el
        // borrador ANTES de vaciar el formulario (sin preguntar: no se
        // pierde nada y el banner permite retomarlo).
        if (type === 'gym' && this.isWorkoutActive && this.editing.type !== 'gym') {
            this.saveDraftNow();
            this.showToast('Entreno en curso guardado como borrador', 'info');
        }
        this.editing = { type, id };
        const tabFor = { especifico: 'especifico', gym: 'gimnasio', tests: 'tests', competiciones: 'competiciones' };
        this.switchTab(tabFor[type]);
        if (type === 'especifico') {
            // 4.29: el formulario vive en la sub-vista Registrar.
            this.switchEspView('registrar');
            document.getElementById('esp-fecha').value = item.fecha || '';
            const discSel = document.getElementById('esp-disciplina');
            const known = ['Jabalina', 'Velocidad', 'Saltos', 'Lanzamientos', 'Fondo', 'Fuerza', 'Técnica general'];
            if (discSel) discSel.value = known.includes(item.disciplina) ? item.disciplina : 'Otra';
            const otraEl = document.getElementById('esp-disciplina-otra');
            if (otraEl) otraEl.value = known.includes(item.disciplina) ? '' : (item.disciplina || '');
            this.onEspDisciplinaChange();
            document.getElementById('esp-rpe').value = item.rpe || '';
            document.getElementById('esp-tipo').value = item.tipo || '';
            document.getElementById('esp-duracion').value = item.duracionMin ?? '';
            document.getElementById('esp-foco').value = item.foco || '';
            document.getElementById('esp-viento').value = item.viento || '';
            document.getElementById('esp-clima').value = item.clima || '';
            document.getElementById('esp-calentamiento').value = item.calentamiento || '';
            document.getElementById('esp-principal').value = item.principal || item.contenido || '';
            document.getElementById('esp-vuelta').value = item.vuelta || '';
            document.getElementById('esp-notas').value = item.notas || '';
            this.markEditing('form-especifico');
            document.getElementById('form-especifico')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (type === 'tests') {
            if (item.tipo === 'gimnasio') {
                this.setTestType('gimnasio');
                this._editingTestVerified = item.verificado === true;
                document.getElementById('test-gym-fecha').value = item.fecha || '';
                const sel = document.getElementById('test-gym-ejercicio');
                if (sel && item.ejercicio && !this.data.ejerciciosCatalogo.includes(item.ejercicio)) this.data.ejerciciosCatalogo.push(item.ejercicio);
                if (sel) sel.value = item.ejercicio || '';
                // Verificado: el peso ES el 1RM real. Estimado antiguo: se
                // conserva peso+reps para recalcular con Epley al guardar.
                document.getElementById('test-gym-peso').value = item.verificado === true ? (item.resultado ?? item.peso ?? '') : (item.peso ?? '');
                document.getElementById('test-gym-reps').value = item.verificado === true ? 1 : (item.reps ?? '');
                const notasEl = document.getElementById('test-gym-notas');
                if (notasEl) notasEl.value = item.notas || '';
                this.markEditing('form-test-gym');
            } else {
                this.setTestType('lanzamientos');
                document.getElementById('test-lanz-fecha').value = item.fecha || '';
                document.getElementById('test-lanz-tipo').value = item.subtipo || '';
                document.querySelectorAll('.test-lanz-val').forEach((inp, i) => { inp.value = (item.intentos && item.intentos[i] != null) ? item.intentos[i] : ''; });
                this.markEditing('form-test-lanz');
            }
            document.getElementById('form-test-gym')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (type === 'competiciones') {
            // 4.31: el formulario vive en la sub-vista Registrar.
            this.switchCompView('registrar');
            document.getElementById('comp-fecha').value = item.fecha || '';
            document.getElementById('comp-nombre').value = item.nombre || '';
            const disc = document.getElementById('comp-disciplina');
            if (disc) disc.value = item.disciplina || '100m';
            this.updateCompeticionForm();
            document.getElementById('comp-resultado').value = item.resultado || '';
            document.getElementById('comp-notas').value = item.notas || '';
            if (item.viento != null) document.getElementById('comp-viento').value = item.viento;
            document.querySelectorAll('.comp-int').forEach((inp, i) => { inp.value = (item.intentos && item.intentos[i]) || ''; });
            if (item.progresion != null) document.getElementById('comp-progresion').value = item.progresion;
            if (item.combinadas) document.querySelectorAll('.input-combinada').forEach(inp => { inp.value = item.combinadas[inp.dataset.prueba] || ''; });
            this.markEditing('form-competicion');
            document.getElementById('form-competicion')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (type === 'gym') {
            // RONDA 4: el formulario vive en la sub-vista Entrenar; sin este
            // cambio quedaria oculto en Historial (PLAN-V4 §3.3).
            this.switchGymView('entrenar');
            // RONDA 4.1 (bug 4): al editar se para el reloj y el descanso
            // previos, y se conserva la duracion original de la sesion.
            this.stopSessionClock();
            this.stopRestTimer();
            this._editingGymDuration = item.duracion || null;
            this.isWorkoutActive = true;
            document.getElementById('gym-preworkout-launcher')?.classList.add('hidden');
            document.getElementById('gym-active-workspace')?.classList.remove('hidden');
            document.getElementById('gym-fecha').value = item.fecha || '';
            document.getElementById('gym-nombre').value = item.nombre || '';
            const container = document.getElementById('gym-ejercicios-container');
            if (container) container.innerHTML = '';
            (item.ejercicios || []).forEach(ej => {
                const tipo = ej.tipo || ((ej.series || []).some(sv => isTimeSeries(sv)) ? 'tiempo' : 'peso');
                this.agregarEjercicioGym(ej.ejercicio, (ej.series || []).map(sv => ({ kg: sv.kg, reps: sv.reps, tiempoSeg: sv.tiempoSeg, type: sv.type, done: sv.done })), null, tipo);
                const card = container ? container.lastElementChild : null;
                card?.querySelectorAll('.serie-row').forEach((row, i) => {
                    const s = ej.series[i]; if (!s) return;
                    // RONDA 2: el tipo W/F ya viene puesto por buildSerieRowHTML;
                    // aqui solo se restaura el estado "hecha".
                    if (s.done) {
                        row.dataset.done = 'true';
                        row.classList.add('serie-completed');
                        const btn = row.querySelector('.btn-serie-check');
                        if (btn) btn.className = 'btn-serie-check w-9 h-8 rounded-lg bg-emerald-500 text-black font-black flex items-center justify-center transition shadow-md shadow-emerald-500/20';
                    }
                });
            });
            if (!(item.ejercicios || []).length) this.resetGymFormToDefault();
            this._woPage = 0;
            this._woMinimized = false;
            this.updateLiveGymStats();
            this.renderWoPager();
            this.markEditing('form-gym');
            document.getElementById('form-gym')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        this.showToast('Editando registro — guarda para aplicar los cambios', 'info');
    }

    // ---- Copia de seguridad JSON (mismo esquema que el documento de Firestore) ----
    exportBackup() {
        if (!this.currentUser) { this.showToast('Inicia sesión para exportar tu copia de seguridad', 'error'); return; }
        const payload = { userId: this.currentUser.uid, userEmail: this.currentUser.email, ...this.data };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `athletics-pro-backup-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        this.showToast('Copia de seguridad descargada', 'success');
    }

    validateBackupData(obj) {
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('El archivo no es un JSON de Athletics Pro válido.');
        const arr = (v, name) => { if (v === undefined) return []; if (!Array.isArray(v)) throw new Error(`El campo "${name}" debe ser una lista.`); return v; };
        const objField = (v, name) => { if (v === undefined) return {}; if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`El campo "${name}" debe ser un objeto.`); return v; };
        const data = {
            userName: typeof obj.userName === 'string' ? obj.userName : '',
            bodyWeight: (typeof obj.bodyWeight === 'number' && obj.bodyWeight >= 35 && obj.bodyWeight <= 250) ? obj.bodyWeight : 75,
            especifico: arr(obj.especifico, 'especifico'),
            // RONDA 4.1 (bug 3): sesiones de gym normalizadas (ejercicios
            // y series siempre arrays; series mezcladas peso/tiempo se
            // dividen en dos entradas para no perder ninguna).
            gym: arr(obj.gym, 'gym').map(s => normalizeGymSession(s)).filter(Boolean),
            tests: arr(obj.tests, 'tests'),
            competiciones: arr(obj.competiciones, 'competiciones'),
            rmBase: objField(obj.rmBase, 'rmBase'),
            rmManual: objField(obj.rmManual, 'rmManual'),
            ejerciciosCatalogo: mergeCatalogue(obj.ejerciciosCatalogo),
            customRoutines: arr(obj.customRoutines, 'customRoutines'),
            arcadeRecords: objField(obj.arcadeRecords, 'arcadeRecords'),
            // 4.26: copia antigua sin antropometria conserva la actual
            // (validateBackupData no conoce this.data: se repone al importar).
            antropometria: obj.antropometria === undefined ? null : arr(obj.antropometria, 'antropometria'),
            antropometriaPerfil: obj.antropometriaPerfil === undefined ? null : objField(obj.antropometriaPerfil, 'antropometriaPerfil'),
            // 4.29: mismo patron para el perfil de la guia: una copia
            // antigua sin guiaPerfil conserva el actual al importar.
            // Las sesiones de guia viajan dentro de especifico[].
            guiaPerfil: obj.guiaPerfil === undefined ? null : objField(obj.guiaPerfil, 'guiaPerfil')
        };
        // Cada registro necesita un id estable; si falta, se genera uno (no se
        // inventan datos: solo se completa el identificador tecnico).
        ['especifico', 'gym', 'tests', 'competiciones', 'antropometria'].forEach(k => { if (!Array.isArray(data[k])) return;
            data[k] = data[k].filter(x => x && typeof x === 'object').map((x, i) => x.id ? x : { ...x, id: `backup-${Date.now()}-${i}` });
        });
        return data;
    }

    // RONDA 4.1: valida SOLO las secciones presentes en un archivo
    // parcial (sin normalizar las ausentes a []: eso borraria el resto).
    validatePartialBackupData(parsed) {
        const out = {};
        BACKUP_SECTION_KEYS.forEach(k => {
            if (!(k in parsed)) return;
            if (!Array.isArray(parsed[k])) throw new Error(`El campo "${k}" debe ser una lista.`);
            let items = parsed[k].filter(x => x && typeof x === 'object')
                .map((x, i) => x.id ? x : { ...x, id: `backup-${Date.now()}-${i}` });
            if (k === 'gym') items = items.map(s => normalizeGymSession(s)).filter(Boolean);
            out[k] = items;
        });
        return out;
    }

    // RONDA 4.1: exporta solo una seccion con el mismo formato de campo
    // que la copia completa (p. ej. {competiciones: [...]}).
    exportSectionBackup(section) {
        if (!this.currentUser) { this.showToast('Inicia sesión para exportar tu copia de seguridad', 'error'); return; }
        if (!BACKUP_SECTION_KEYS.includes(section)) return;
        const payload = { [section]: this.data[section] || [] };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `athletics-pro-${section}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        this.showToast(`Sección «${section}» exportada (${(this.data[section] || []).length} registros)`, 'success');
    }

    async importBackupFile(input) {
        const file = input?.files?.[0];
        if (!file || !this.currentUser) { if (input) input.value = ''; return; }
        // RONDA 4.1 (bug 1): sin carga inicial valida no se importa
        // nada (fusionar sobre datos vacios seria perder el historial).
        if (!this._dataLoaded) {
            this.showToast('Tus datos aún no se han cargado: pulsa «Reintentar» antes de importar una copia.', 'error');
            input.value = '';
            return;
        }
        let parsed;
        try { parsed = JSON.parse(await file.text()); }
        catch (e) { this.showToast('No se pudo leer el archivo: no es un JSON válido', 'error'); input.value = ''; return; }
        // RONDA 4.1 (parciales): un archivo con solo algunas secciones y
        // sin userId es un PARCIAL: se fusiona por id, nunca sobrescribe
        // el resto con []. Un archivo completo (con userId, o con las 4
        // secciones) sigue el flujo de siempre: sobrescritura con aviso.
        const present = BACKUP_SECTION_KEYS.filter(k => k in parsed);
        const isPartial = !('userId' in parsed) && present.length > 0 && present.length < BACKUP_SECTION_KEYS.length;
        // 4.26: un parcial de antropometria tambien puede traer el perfil.
        if (isPartial) {
            let partial;
            try { partial = this.validatePartialBackupData(parsed); }
            catch (e) { this.showToast(e.message, 'error'); input.value = ''; return; }
            const { merged, counts } = mergeBackupSections(this.data, partial);
            const countsTxt = Object.entries(counts).map(([k, c]) => `${k}: +${c.added} nuevos, ${c.updated} actualizados`).join(' · ');
            const ok = await this.showConfirm({ title: 'Importar copia parcial', message: `Fusionar, sin borrar nada. ${countsTxt}. Los registros del archivo se añaden o actualizan por id; el resto de tus datos no se toca.`, confirmText: 'Fusionar copia' });
            if (!ok) { input.value = ''; return; }
            this.data = merged;
            await this.saveToCloud();
            input.value = '';
            this.renderAll();
            this.showToast(`Copia parcial fusionada: ${countsTxt}`, 'success');
            return;
        }
        let data;
        try { data = this.validateBackupData(parsed); }
        catch (e) { this.showToast(e.message, 'error'); input.value = ''; return; }
        if (data.antropometria === null) data.antropometria = this.data.antropometria || [];
        if (data.antropometriaPerfil === null) data.antropometriaPerfil = this.data.antropometriaPerfil || {};
        if (data.guiaPerfil === null) data.guiaPerfil = this.data.guiaPerfil || {};
        const counts = `específico: ${data.especifico.length}, gimnasio: ${data.gym.length}, tests: ${data.tests.length}, competiciones: ${data.competiciones.length}, antropometría: ${data.antropometria.length}`;
        const ok = await this.showConfirm({ title: 'Restaurar copia de seguridad', message: `Copia con ${counts}. ATENCIÓN: esto SOBRESCRIBIRÁ tus datos actuales en la nube con los del archivo. Esta acción no se puede deshacer.`, confirmText: 'Restaurar y sobrescribir', danger: true });
        if (!ok) { input.value = ''; return; }
        this.data = data;
        // La copia completa sustituye todos los datos: es seguro guardar.
        this._dataLoaded = true;
        await this.saveToCloud();
        const bwInput = document.getElementById('gym-bodyweight-input');
        if (bwInput) bwInput.value = this.data.bodyWeight || 75;
        input.value = '';
        this.renderAll();
        this.showToast('Copia de seguridad restaurada', 'success');
    }

    // Reintento manual tras un fallo de carga (bug 1).
    async retryLoadUserData() {
        document.getElementById('load-error-banner')?.classList.add('hidden');
        this._loadError = null;
        await this.loadUserData();
        if (this._dataLoaded) {
            this.renderAll();
            this.resetGymFormToDefault();
            // RONDA 4.4: como al iniciar sesión (ver onAuthStateChanged).
            this.restoreNavState();
            this.showToast('Datos cargados correctamente', 'success');
        }
    }

    async loadUserData() {
        try {
            const q = query(collection(db, "atletismo_users"), where("userId", "==", this.currentUser.uid));
            const qs = await getDocs(q);
            if (!qs.empty) {
                const d = qs.docs[0].data();
                this.data = { 
                    userName: d.userName || "",
                    bodyWeight: d.bodyWeight || 75,
                    especifico: d.especifico||[], 
                    gym: d.gym||[], 
                    tests: d.tests||[], 
                    competiciones: d.competiciones||[], 
                    rmBase: d.rmBase||{},
                    rmManual: d.rmManual||{},
                    ejerciciosCatalogo: mergeCatalogue(d.ejerciciosCatalogo),
                    customRoutines: d.customRoutines || [],
                    arcadeRecords: d.arcadeRecords || {},
                    antropometria: Array.isArray(d.antropometria) ? d.antropometria : [],
                    antropometriaPerfil: (d.antropometriaPerfil && typeof d.antropometriaPerfil === 'object') ? d.antropometriaPerfil : {},
                    // 4.29: lista blanca: sin esta linea, guiaPerfil
                    // se perderia al cargar y el siguiente guardado lo
                    // borraria de la nube.
                    guiaPerfil: (d.guiaPerfil && typeof d.guiaPerfil === 'object') ? d.guiaPerfil : {}
                };

                const sortDesc = (a, b) => new Date(b.fecha) - new Date(a.fecha);
                this.data.especifico.sort(sortDesc);
                this.data.gym.sort(sortDesc);
                this.data.tests.sort(sortDesc);
                this.data.competiciones.sort(sortDesc);
                this.data.antropometria.sort(sortDesc);

            } else {
                this.resetData();
            }
            // RONDA 4.1 (bug 1): la carga termino bien; solo ahora se
            // permite guardar en la nube.
            this._dataLoaded = true;
            this._loadError = null;
            document.getElementById('load-error-banner')?.classList.add('hidden');
        } catch(e) {
            // RONDA 4.1 (bug 1): un fallo de red ya NO deja this.data vacio
            // en silencio para que el siguiente guardado lo sobrescriba
            // todo. Se marca no cargado y se muestra error con reintento.
            this._dataLoaded = false;
            this._loadError = e;
            document.getElementById('load-error-banner')?.classList.remove('hidden');
            console.error('Athletics Pro: no se pudieron cargar los datos', e);
        }
    }

    async saveToCloud() {
        if(!this.currentUser) return;
        // RONDA 4.1 (bug 1): si la carga inicial fallo (o aun no termino),
        // NO escribir: un documento casi vacio borraria todo el historial.
        if (!this._dataLoaded) {
            this.showToast('Tus datos aún no se han cargado: no se guarda nada hasta que la carga funcione. Pulsa «Reintentar».', 'error');
            return;
        }
        this._gymTopCache = null; // MEJORA-V2: tras guardar, el Top Global se recalcula

        const sortDesc = (a, b) => new Date(b.fecha) - new Date(a.fecha);
        if(this.data.especifico) this.data.especifico.sort(sortDesc);
        if(this.data.gym) this.data.gym.sort(sortDesc);
        if(this.data.tests) this.data.tests.sort(sortDesc);
        if(this.data.competiciones) this.data.competiciones.sort(sortDesc);
        if(this.data.antropometria) this.data.antropometria.sort(sortDesc);

        try {
            const q = query(collection(db, "atletismo_users"), where("userId", "==", this.currentUser.uid));
            const qs = await getDocs(q);
            const payload = { userId: this.currentUser.uid, userEmail: this.currentUser.email, ...this.data };
            if(qs.empty) await addDoc(collection(db, "atletismo_users"), payload);
            else await setDoc(doc(db, "atletismo_users", qs.docs[0].id), payload);
        } catch(e) {
            // RONDA 4.1 (bug 1): el error de guardado ya no se traga.
            console.error('Athletics Pro: no se pudo guardar en la nube', e);
            this.showToast('No se pudo guardar en la nube. Revisa la conexión e inténtalo de nuevo.', 'error');
        }
    }

    // RONDA 4.3: especifico profesional. Campos nuevos OPCIONALES
    // (tipo, duracionMin, foco, viento, clima, bloques). Los campos
    // antiguos (fecha, disciplina, rpe, contenido, notas) no cambian y
    // `contenido` se construye con los 3 bloques para que el historial
    // antiguo y el nuevo se lean igual.
    espDisciplinaOf(item) {
        return (item && item.disciplina) || '';
    }
    onEspDisciplinaChange() {
        const sel = document.getElementById('esp-disciplina');
        const otra = document.getElementById('esp-disciplina-otra');
        if (otra) otra.classList.toggle('hidden', !sel || sel.value !== 'Otra');
    }
    async applyEspTemplate() {
        const key = document.getElementById('esp-plantilla')?.value || '';
        const tpl = ESP_TEMPLATES[key];
        if (!tpl) { this.showToast('Elige una plantilla primero.', 'error'); return; }
        const hasContent = ['esp-calentamiento', 'esp-principal', 'esp-vuelta'].some(id => (document.getElementById(id)?.value || '').trim());
        if (hasContent) {
            const ok = await this.showConfirm({ title: '¿Cargar plantilla?', message: 'Se sustituirán los bloques de calentamiento, parte principal y vuelta a la calma que ya has escrito.', confirmText: 'Cargar plantilla' });
            if (!ok) return;
        }
        document.getElementById('esp-calentamiento').value = tpl.calentamiento;
        document.getElementById('esp-principal').value = tpl.principal;
        document.getElementById('esp-vuelta').value = tpl.vuelta;
        const disc = document.getElementById('esp-disciplina');
        if (disc && ESP_TEMPLATES[key]) disc.value = key;
        this.onEspDisciplinaChange();
        this.showToast(`Plantilla de ${key} cargada`, 'success');
    }
    repeatLastEspSession() {
        const discSel = document.getElementById('esp-disciplina')?.value || '';
        const disc = discSel === 'Otra' ? (document.getElementById('esp-disciplina-otra')?.value || '').trim() : discSel;
        const list = (this.data.especifico || []).filter(x => !disc || x.disciplina === disc);
        const last = list[0];
        if (!last) { this.showToast('No hay ninguna sesión anterior de esa disciplina.', 'error'); return; }
        const today = new Date().toISOString().split('T')[0];
        document.getElementById('esp-fecha').value = today;
        document.getElementById('esp-rpe').value = last.rpe ?? 8;
        document.getElementById('esp-tipo').value = last.tipo || '';
        document.getElementById('esp-duracion').value = last.duracionMin ?? '';
        document.getElementById('esp-foco').value = last.foco || '';
        document.getElementById('esp-viento').value = last.viento || '';
        document.getElementById('esp-clima').value = last.clima || '';
        document.getElementById('esp-calentamiento').value = last.calentamiento || '';
        document.getElementById('esp-principal').value = last.principal || last.contenido || '';
        document.getElementById('esp-vuelta').value = last.vuelta || '';
        document.getElementById('esp-notas').value = last.notas || '';
        this.showToast(`Última sesión de ${last.disciplina} cargada como base`, 'success');
    }
    setEspFilterDisc(v) { this.espFilterDisc = v || 'todas'; this.renderEspecificoList(); }
    setEspFilterWeek(v) { this.espFilterWeek = v || 'todas'; this.renderEspecificoList(); }
    async saveEspecifico() {
        const discSel = document.getElementById('esp-disciplina').value;
        const disciplina = discSel === 'Otra'
            ? (document.getElementById('esp-disciplina-otra')?.value || '').trim()
            : discSel;
        const calentamiento = (document.getElementById('esp-calentamiento')?.value || '').trim();
        const principal = (document.getElementById('esp-principal')?.value || '').trim();
        const vuelta = (document.getElementById('esp-vuelta')?.value || '').trim();
        const contenido = buildEspContenido({ calentamiento, principal, vuelta });
        if (!disciplina || !contenido) {
            this.showToast('Falta la disciplina y la parte principal de la sesión.', 'error');
            return;
        }
        const duracionMin = parseInt(document.getElementById('esp-duracion')?.value);
        const wasEditing = this.editing.type === 'especifico';
        // 4.29: al editar una sesion de la guia desde el formulario,
        // se conserva su campo guia{} (el formulario no lo conoce y
        // sustituir el elemento entero lo borraria).
        const oldEsp = wasEditing ? this.data.especifico.find(x => x.id === this.editing.id) : null;
        const nuevo = {
            id: wasEditing ? this.editing.id : Date.now().toString(),
            fecha: document.getElementById('esp-fecha').value,
            disciplina,
            rpe: document.getElementById('esp-rpe').value,
            contenido,
            notas: document.getElementById('esp-notas').value,
            // Campos nuevos OPCIONALES (documentos antiguos no los tienen).
            ...(calentamiento ? { calentamiento } : {}),
            ...(principal ? { principal } : {}),
            ...(vuelta ? { vuelta } : {}),
            ...((document.getElementById('esp-tipo')?.value || '') ? { tipo: document.getElementById('esp-tipo').value } : {}),
            ...(!isNaN(duracionMin) && duracionMin > 0 ? { duracionMin } : {}),
            ...((document.getElementById('esp-foco')?.value || '').trim() ? { foco: document.getElementById('esp-foco').value.trim() } : {}),
            ...((document.getElementById('esp-viento')?.value || '').trim() ? { viento: document.getElementById('esp-viento').value.trim() } : {}),
            ...((document.getElementById('esp-clima')?.value || '').trim() ? { clima: document.getElementById('esp-clima').value.trim() } : {}),
            ...(oldEsp && oldEsp.guia ? { guia: oldEsp.guia } : {})
        };
        if (wasEditing) {
            const i = this.data.especifico.findIndex(x => x.id === this.editing.id);
            if (i >= 0) this.data.especifico[i] = nuevo; else this.data.especifico.unshift(nuevo);
        } else this.data.especifico.unshift(nuevo);
        await this.saveToCloud();
        document.getElementById('form-especifico')?.reset();
        // El reset deja la disciplina en su valor por defecto; oculta el
        // campo "Otra" si se habia mostrado.
        this.onEspDisciplinaChange();
        if (wasEditing) this.clearEditUI();
        this.showToast(wasEditing ? "Sesión específica actualizada" : "Sesión específica guardada", 'success');
        this.renderAll();
    }

    async saveGym() {
        const wasEditingGymEarly = this.editing.type === 'gym';
        // RONDA 4.1 (bug 7): al editar, la sesion vieja se quita ANTES de
        // calcular mejores marcas y rmBase; si no, la marca vieja (mas
        // alta) seguiria contando y el 1RM nunca bajaria.
        let oldGymExercises = [];
        let oldGymSession = null;
        if (wasEditingGymEarly) {
            const oldIdx = this.data.gym.findIndex(x => x.id === this.editing.id);
            if (oldIdx >= 0) {
                oldGymSession = this.data.gym[oldIdx];
                oldGymExercises = (oldGymSession.ejercicios || []).map(e => e.ejercicio);
                this.data.gym.splice(oldIdx, 1);
                this.recomputeRmBaseFor(oldGymExercises);
            }
        }
        const cards = document.querySelectorAll('#gym-ejercicios-container .gym-ex-card');
        const ejercicios = [];
        let totalVolumen = 0;
        let totalTimeSec = 0;
        let totalSeriesCount = 0;
        let rankUpMessages = [];
        let prMessages = [];

        cards.forEach(card => {
            const ejNombre = card.querySelector('.gym-ej-nombre').value;
            const prevBest = this.getBest1RMForExercise(ejNombre);
            const prevRank = this.calculateExerciseRank(ejNombre, prevBest, this.data.bodyWeight);

            const series = [];
            let sessionBestEst = 0;

            const cardType = this.cardExerciseType(card);
            card.querySelectorAll('.serie-row').forEach(row => {
                const setType = row.dataset.settype || 'normal';
                const done = row.dataset.done === 'true';
                if (cardType === 'tiempo') {
                    // RONDA 2: series de tiempo guardan solo segundos; no
                    // entran en volumen, 1RM ni rangos.
                    const sec = Math.round(this.getRowTimeSec(row));
                    if (sec > 0) {
                        series.push({ tiempoSeg: sec, type: setType, done });
                        totalTimeSec += sec;
                        totalSeriesCount++;
                    }
                    return;
                }
                const kg = parseFloat(row.querySelector('.serie-kg').value) || 0;
                const reps = parseInt(row.querySelector('.serie-reps').value) || 0;
                if (kg > 0 || reps > 0) {
                    series.push({
                        kg,
                        reps,
                        type: setType,
                        done
                    });
                    totalVolumen += kg * reps;
                    totalSeriesCount++;
                    if (setType !== 'warmup') {
                        const est = kg * (1 + 0.0333 * reps);
                        if (est > sessionBestEst) sessionBestEst = est;
                    }
                }
            });

            if (series.length > 0) {
                ejercicios.push({ ejercicio: ejNombre, tipo: cardType, series });
                const roundedEst = Math.round(sessionBestEst);
                if (roundedEst > prevBest && prevBest > 0) {
                    prMessages.push(`${ejNombre} (${roundedEst} kg 1RM est.)`);
                }
                if (roundedEst > 0 && roundedEst > (this.data.rmBase[ejNombre] || 0)) {
                    this.data.rmBase[ejNombre] = roundedEst;
                }
                const newRank = this.calculateExerciseRank(ejNombre, Math.max(prevBest, roundedEst), this.data.bodyWeight);
                if (newRank.index > prevRank.index) {
                    rankUpMessages.push(`${ejNombre} → ${newRank.name}`);
                }
            }
        });

        if (ejercicios.length === 0) {
            // La sesion vieja se quito arriba para calcular: si no se
            // guarda nada, se restaura en memoria (no se llego a subir).
            if (oldGymSession) { this.data.gym.unshift(oldGymSession); this.recomputeRmBaseFor(oldGymExercises); }
            this.showToast("Añade al menos un ejercicio con al menos una serie con datos (kilos/reps o tiempo).", "error");
            return;
        }

        const fechaVal = document.getElementById('gym-fecha').value;
        const nombreVal = document.getElementById('gym-nombre').value;
        // RONDA 4.1 (bug 4): al editar se conserva la duracion original
        // (el reloj esta parado en 00:00); al crear, la del cronometro.
        const duration = (wasEditingGymEarly && this._editingGymDuration)
            ? this._editingGymDuration
            : (document.getElementById('gym-session-timer')?.textContent || '00:00');
        this._editingGymDuration = null;

        this.stopRestTimer();
        this.stopSessionClock();
        this.isWorkoutActive = false;

        const wasEditingGym = wasEditingGymEarly;
        const nuevoGym = {
            id: wasEditingGym ? this.editing.id : Date.now().toString(),
            fecha: fechaVal,
            nombre: nombreVal,
            duracion: duration,
            volumenTotal: Math.round(totalVolumen),
            tiempoTotal: Math.round(totalTimeSec),
            ejercicios
        };
        if (wasEditingGym) {
            // La sesion vieja ya se quito arriba; la nueva entra ordenada.
            this.data.gym.unshift(nuevoGym);
            this.recomputeRmBaseFor([...new Set([...oldGymExercises, ...ejercicios.map(e => e.ejercicio)])]);
        } else this.data.gym.unshift(nuevoGym);

        await this.saveToCloud();
        this.clearGymDraft();
        sfx.playCheer();

        const today = new Date().toISOString().split('T')[0];
        document.getElementById('gym-fecha').value = today;
        document.getElementById('gym-nombre').value = '';
        this.resetGymFormToDefault();

        document.getElementById('gym-active-workspace')?.classList.add('hidden');
        document.getElementById('gym-preworkout-launcher')?.classList.remove('hidden');
        this._woPage = 0;
        this._woMinimized = false;
        this.renderWoPager();

        this.renderAll();
        if (wasEditingGym) this.clearEditUI();

        this.openWorkoutSummaryModal({
            nombre: nombreVal,
            fecha: fechaVal,
            duracion: duration,
            volumenTotal: Math.round(totalVolumen),
            tiempoTotal: Math.round(totalTimeSec),
            totalSeries: totalSeriesCount,
            ejercicios,
            rankUps: rankUpMessages,
            prs: prMessages
        });
    }

    // RONDA 4.3: "Verificar 1RM real". El 1RM estimado ya se calcula
    // solo desde las series (Epley) y se ve en Rangos, asi que aqui no
    // se crea otro estimado: se registra un maximo levantado de verdad.
    // El resultado es el kg levantado (reps = 1). Al guardar, rmBase
    // sube como maximo (nunca baja por un intento fallido) y, si se edita
    // un verificado a la baja o se borra, recomputeRmBaseFor lo ajusta.
    // Los tests estimados antiguos (verificado != true) se conservan y
    // se pueden editar con su formula Epley original.
    async saveTestGym() {
        const ejercicio = document.getElementById('test-gym-ejercicio').value;
        const peso = parseFloat(document.getElementById('test-gym-peso').value);
        const repsRaw = document.getElementById('test-gym-reps')?.value;
        const reps = repsRaw ? parseInt(repsRaw) : 1;
        const notas = (document.getElementById('test-gym-notas')?.value || '').trim();
        if (isNaN(peso) || peso <= 0) { this.showToast('Introduce el peso levantado en kg.', 'error'); return; }
        const wasEditing = this.editing.type === 'tests';
        const oldTest = wasEditing ? (this.data.tests || []).find(x => x.id === this.editing.id) : null;
        const legacyEstimated = wasEditing && oldTest && oldTest.verificado !== true && reps > 1 && !isNaN(reps);
        let resultado, verificado;
        if (legacyEstimated) {
            resultado = Math.round(peso * (1 + 0.0333 * reps));
            verificado = false;
        } else {
            resultado = Math.round(peso * 10) / 10;
            verificado = true;
        }
        const nuevo = {
            id: wasEditing ? this.editing.id : Date.now().toString(), tipo: 'gimnasio', fecha: document.getElementById('test-gym-fecha').value,
            ejercicio, peso, reps: legacyEstimated ? reps : 1, resultado, verificado,
            ...(notas ? { notas } : {})
        };
        if (wasEditing) {
            const i = this.data.tests.findIndex(x => x.id === this.editing.id);
            if (i >= 0) this.data.tests[i] = nuevo; else this.data.tests.unshift(nuevo);
        } else this.data.tests.unshift(nuevo);
        // El 1RM verificado/estimado entra en rmBase como maximo; el
        // recomputo posterior lo baja si el test se edita o se borra.
        if (resultado > (this.data.rmBase[ejercicio] || 0)) this.data.rmBase[ejercicio] = resultado;
        if (wasEditing) this.recomputeRmBaseFor([...new Set([ejercicio, oldTest?.ejercicio].filter(Boolean))]);
        await this.saveToCloud();
        document.getElementById('form-test-gym')?.reset();
        if (wasEditing) this.clearEditUI();
        this.showToast(verificado ? `1RM real verificado: ${ejercicio} = ${resultado} kg` : `Test actualizado: 1RM estimado de ${ejercicio} = ${resultado} kg`, 'success');
        this.renderAll();
    }

    // RONDA 4.3: entrada rapida a verificar un 1RM real desde Rangos o
    // desde el aviso de Tests (sin pasar por el formulario de estimados).
    openVerify1RM(ejercicio = '') {
        this.switchTab('tests');
        this.setTestType('gimnasio');
        if (ejercicio) {
            const sel = document.getElementById('test-gym-ejercicio');
            if (sel && !this.data.ejerciciosCatalogo.includes(ejercicio)) this.data.ejerciciosCatalogo.push(ejercicio);
            if (sel) sel.value = ejercicio;
        }
        document.getElementById('form-test-gym')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('test-gym-peso')?.focus();
    }

    async saveTestLanzamiento() {
        const tipo = document.getElementById('test-lanz-tipo').value;
        const intentos = [];
        document.querySelectorAll('.test-lanz-val').forEach(inp => {
            if(!isNaN(parseFloat(inp.value))) intentos.push(parseFloat(inp.value));
        });
        if (intentos.length === 0) { this.showToast("Introduce al menos una marca.", "error"); return; }

        const max = Math.max(...intentos);
        const prom = (intentos.reduce((a,b)=>a+b,0)/intentos.length).toFixed(2);

        const wasEditing = this.editing.type === 'tests';
        const nuevo = {
            id: wasEditing ? this.editing.id : Date.now().toString(), tipo: 'lanzamientos', fecha: document.getElementById('test-lanz-fecha').value,
            subtipo: tipo, intentos, resultado: max, promedio: parseFloat(prom)
        };
        if (wasEditing) {
            const i = this.data.tests.findIndex(x => x.id === this.editing.id);
            if (i >= 0) this.data.tests[i] = nuevo; else this.data.tests.unshift(nuevo);
        } else this.data.tests.unshift(nuevo);
        await this.saveToCloud();
        document.getElementById('form-test-lanz')?.reset();
        document.querySelectorAll('.test-lanz-val').forEach(i => i.value = '');
        if (wasEditing) this.clearEditUI();
        this.showToast(`Test ${wasEditing ? 'actualizado' : 'guardado'}. Marca: ${max}m`, 'success');
        this.renderAll();
    }

    async saveCompeticion() {
        // RONDA 4.1 (bug 13): no guardar competiciones vacias.
        const nombreComp = document.getElementById('comp-nombre').value.trim();
        const resultadoComp = document.getElementById('comp-resultado').value.trim();
        if (!nombreComp || !resultadoComp) {
            this.showToast('Falta el nombre y la marca (resultado).', 'error');
            return;
        }
        const disc = document.getElementById('comp-disciplina').value;
        const datosExtra = {};

        if (!document.getElementById('container-viento')?.classList.contains('hidden')) {
            datosExtra.viento = document.getElementById('comp-viento').value.trim();
        }
        if (!document.getElementById('container-intentos')?.classList.contains('hidden')) {
            const ints = [];
            document.querySelectorAll('.comp-int').forEach(inp => { if(inp.value.trim() !== '') ints.push(inp.value.trim()); });
            datosExtra.intentos = ints;
        }
        if (!document.getElementById('container-progresion')?.classList.contains('hidden')) {
            datosExtra.progresion = document.getElementById('comp-progresion').value.trim();
        }
        if (!document.getElementById('container-combinadas')?.classList.contains('hidden')) {
            const parciales = {};
            document.querySelectorAll('.input-combinada').forEach(inp => {
                if(inp.value.trim() !== '') parciales[inp.dataset.prueba] = inp.value.trim();
            });
            datosExtra.combinadas = parciales;
        }

        const wasEditing = this.editing.type === 'competiciones';
        const nuevo = {
            id: wasEditing ? this.editing.id : Date.now().toString(),
            fecha: document.getElementById('comp-fecha').value,
            nombre: document.getElementById('comp-nombre').value,
            disciplina: disc,
            resultado: document.getElementById('comp-resultado').value.trim(),
            notas: document.getElementById('comp-notas').value,
            ...datosExtra
        };
        if (wasEditing) {
            const i = this.data.competiciones.findIndex(x => x.id === this.editing.id);
            if (i >= 0) this.data.competiciones[i] = nuevo; else this.data.competiciones.unshift(nuevo);
        } else this.data.competiciones.unshift(nuevo);

        await this.saveToCloud();
        document.getElementById('form-competicion')?.reset();
        document.querySelectorAll('.comp-int, .input-combinada, #comp-viento, #comp-progresion').forEach(i => i.value = '');
        this.updateCompeticionForm();
        if (wasEditing) this.clearEditUI();
        this.showToast(wasEditing ? "Competición actualizada" : "Competición registrada", 'success');
        this.renderAll();
    }

    async deleteItem(type, id) {
        const ok = await this.showConfirm({ title: '¿Eliminar registro?', message: 'Se eliminará permanentemente y no se puede deshacer.', confirmText: 'Eliminar', danger: true });
        if (ok) {
            if (this.editing.type === type && this.editing.id === id) this.clearEditUI();
            // RONDA 4.1 (bug 7): al borrar, el rmBase de esos ejercicios
            // se recalcula con lo que queda (puede bajar).
            let affected = [];
            if (type === 'gym') {
                const gone = (this.data.gym || []).find(x => x.id === id);
                affected = (gone?.ejercicios || []).map(e => e.ejercicio);
            } else if (type === 'tests') {
                const gone = (this.data.tests || []).find(x => x.id === id);
                if (gone?.tipo === 'gimnasio' && gone.ejercicio) affected = [gone.ejercicio];
            }
            this.data[type] = this.data[type].filter(x => x.id !== id);
            if (affected.length) this.recomputeRmBaseFor(affected);
            await this.saveToCloud();
            this.showToast("Registro eliminado");
            this.renderAll();
        }
    }

    // ---- RONDA 4.26: ANTROPOMETRIA ----
    // Mediciones fechadas en campos nuevos opcionales (antropometria[]
    // y antropometriaPerfil{}). Solo se guardan medidas en bruto; todo
    // lo derivado se recalcula aqui. Nada sale en Top/Ranking.
    anthroFields() {
        return [
            { group: 'Básicas', hint: 'Báscula y pared. Altura y envergadura apenas cambian en un adulto: mídelas 1-2 veces al año.', guide: 'altura', fields: [
                ['basicas.pesoKg', 'Peso', 'kg', 'Por la mañana, tras ir al baño y antes de desayunar.'],
                ['basicas.alturaCm', 'Altura', 'cm', 'Descalzo, espalda y talones pegados a la pared, mirada al frente.'],
                ['basicas.envergaduraCm', 'Envergadura', 'cm', 'Brazos en cruz contra la pared, de punta a punta de los dedos medios.'],
                ['basicas.alturaSentadoCm', 'Altura sentado', 'cm', 'Sentado en una silla dura contra la pared: del asiento a lo más alto de la cabeza.', 'sentado'],
                ['longitudes.brazoLanzadorCm', 'Brazo lanzador', 'cm', 'Del hueso del hombro a la punta del dedo medio, brazo estirado.'],
                ['longitudes.manoCm', 'Longitud de mano', 'cm', 'De la muñeca a la punta del dedo medio.'],
            ]},
            { group: 'Perímetros', hint: 'Con cinta métrica, en frío y sin «bombeo» de entrenar. Cinta pegada a la piel, horizontal y sin apretar.', guide: 'superior', fields: [
                ['perimetros.cuelloCm', 'Cuello', 'cm', 'Justo por debajo de la nuez.'],
                ['perimetros.pechoCm', 'Pecho', 'cm', 'A la altura del pezón, pasando por debajo de las axilas, tras soltar el aire normal.'],
                ['perimetros.cinturaOmbligoCm', 'Cintura (ombligo)', 'cm', 'A la altura del ombligo. Es la que usa el método Navy.', 'inferior'],
                ['perimetros.cinturaMinimaCm', 'Cintura mínima', 'cm', 'La parte más estrecha entre las costillas y la cadera (medida ISAK).', 'inferior'],
                ['perimetros.caderaCm', 'Cadera / glúteo', 'cm', 'Por la parte más ancha de los glúteos, cinta horizontal. Queda por debajo de la elástica del pantalón.', 'inferior'],
                ['perimetros.brazoFlexionadoDCm', 'Brazo flexionado D', 'cm', 'En lo más grueso del bíceps, con el brazo flexionado y apretando.'],
                ['perimetros.brazoFlexionadoICm', 'Brazo flexionado I', 'cm', 'Igual que el derecho, en el brazo izquierdo.'],
                ['perimetros.brazoRelajadoDCm', 'Brazo relajado D', 'cm', 'En lo más grueso, brazo colgando relajado.'],
                ['perimetros.brazoRelajadoICm', 'Brazo relajado I', 'cm', 'Igual que el derecho, en el brazo izquierdo.'],
                ['perimetros.antebrazoDCm', 'Antebrazo D', 'cm', 'En lo más grueso del antebrazo, puño sin apretar.'],
                ['perimetros.antebrazoICm', 'Antebrazo I', 'cm', 'Igual que el derecho, en el izquierdo.'],
                ['perimetros.musloMedioCm', 'Muslo medio', 'cm', 'En el punto medio entre la cadera y la rodilla, de pie con el peso repartido.', 'inferior'],
                ['perimetros.pantorrillaCm', 'Pantorrilla', 'cm', 'En la parte más gruesa de la pantorrilla.', 'inferior'],
            ]},
            { group: 'Pliegues (opcional)', hint: 'Solo si tienes plicómetro y alguien que te mida: la espalda no te la puedes medir bien tú solo. Siempre la misma persona, si puede ser.', guide: 'pliegues', fields: [
                ['pliegues.tricepsMm', 'Tríceps', 'mm', 'Parte trasera del brazo, en el punto medio entre hombro y codo.'],
                ['pliegues.subescapularMm', 'Subescapular', 'mm', 'Justo por debajo de la punta inferior del omóplato.'],
                ['pliegues.bicepsMm', 'Bíceps', 'mm', 'Parte delantera del brazo, en el mismo punto medio que el tríceps.'],
                ['pliegues.crestaIliacaMm', 'Cresta ilíaca', 'mm', 'Sobre el hueso de la cadera, en el lateral.'],
                ['pliegues.supraespinalMm', 'Supraespinal', 'mm', 'Encima de la cresta ilíaca, hacia la parte delantera.'],
                ['pliegues.abdominalMm', 'Abdominal', 'mm', 'A unos 5 cm a la derecha del ombligo.'],
                ['pliegues.musloAnteriorMm', 'Muslo anterior', 'mm', 'Parte delantera del muslo, en su punto medio.'],
                ['pliegues.pantorrillaMedialMm', 'Pantorrilla medial', 'mm', 'Cara interna de la pantorrilla, en su parte más gruesa.'],
            ]},
            { group: 'Diámetros (opcional)', hint: 'Con paquímetro. Sirven para el somatotipo; apenas cambian en un adulto.', guide: 'pliegues', fields: [
                ['diametros.humeroCm', 'Diámetro de húmero (codo)', 'cm', 'Entre los dos huesos del codo, brazo flexionado 90°.'],
                ['diametros.femurCm', 'Diámetro de fémur (rodilla)', 'cm', 'Entre los dos huesos de la rodilla, sentado con la rodilla a 90°.'],
                ['diametros.biacromialCm', 'Ancho de hombros', 'cm', 'De hueso a hueso de los hombros por detrás.'],
                ['diametros.biiliocristalCm', 'Ancho de pelvis', 'cm', 'Entre los dos huesos laterales de la cadera.'],
            ]},
        ];
    }
    anthroGet(m, path) {
        if (!m) return null;
        const v = path.split('.').reduce((o, k) => (o && typeof o === 'object') ? o[k] : null, m);
        const n = parseFloat(v);
        return isFinite(n) && n > 0 ? n : null;
    }
    anthroAge(fecha) {
        const dob = this.data.antropometriaPerfil?.fechaNacimiento;
        if (!dob || !fecha) return null;
        const a = new Date(dob), b = new Date(fecha);
        if (isNaN(a) || isNaN(b)) return null;
        let age = b.getFullYear() - a.getFullYear();
        if (b < new Date(b.getFullYear(), a.getMonth(), a.getDate())) age--;
        return age >= 5 && age <= 100 ? age : null;
    }
    // Calculos derivados de una medicion. Devuelve solo lo que los
    // datos permiten; el % de grasa siempre con metodo y margen.
    anthroCalc(m) {
        const g = p => this.anthroGet(m, p);
        const peso = g('basicas.pesoKg'), altura = g('basicas.alturaCm');
        const sexo = this.data.antropometriaPerfil?.sexo || '';
        const out = {};
        if (peso && altura) {
            out.imc = peso / Math.pow(altura / 100, 2);
            out.rohrer = peso / Math.pow(altura / 100, 3);
            out.hwr = altura / Math.cbrt(peso);
        }
        const env = g('basicas.envergaduraCm'), sentado = g('basicas.alturaSentadoCm');
        if (env && altura) { out.envRel = env / altura * 100; out.envDif = env - altura; }
        if (sentado && altura) { out.cormico = sentado / altura * 100; out.piernaEst = altura - sentado; }
        const cint = g('perimetros.cinturaOmbligoCm'), cad = g('perimetros.caderaCm'), cuello = g('perimetros.cuelloCm');
        if (cint && altura) out.cinturaAltura = cint / altura;
        if (cint && cad) out.cinturaCadera = cint / cad;
        const asym = (d, i) => (d && i) ? (d - i) / ((d + i) / 2) * 100 : null;
        out.asimBrazo = asym(g('perimetros.brazoFlexionadoDCm'), g('perimetros.brazoFlexionadoICm'));
        out.asimAntebrazo = asym(g('perimetros.antebrazoDCm'), g('perimetros.antebrazoICm'));
        const pl = k => g('pliegues.' + k);
        const s6keys = ['tricepsMm', 'subescapularMm', 'supraespinalMm', 'abdominalMm', 'musloAnteriorMm', 'pantorrillaMedialMm'];
        if (s6keys.every(k => pl(k))) out.suma6 = s6keys.reduce((a, k) => a + pl(k), 0);
        if (out.suma6 && pl('bicepsMm') && pl('crestaIliacaMm')) out.suma8 = out.suma6 + pl('bicepsMm') + pl('crestaIliacaMm');
        out.grasa = [];
        if (out.suma6 && sexo === 'hombre') out.grasa.push({ metodo: 'Carter (Σ6 pliegues)', pct: 0.1051 * out.suma6 + 2.585, margen: 'el que seguimos' });
        const s4 = ['tricepsMm', 'subescapularMm', 'supraespinalMm', 'abdominalMm'];
        if (s4.every(k => pl(k)) && sexo === 'hombre') out.grasa.push({ metodo: 'Faulkner (Σ4 pliegues)', pct: 0.153 * s4.reduce((a, k) => a + pl(k), 0) + 5.783, margen: 'orientativo' });
        if (altura && cuello && cint && sexo) {
            let D = null;
            if (sexo === 'hombre' && cint > cuello) D = 1.0324 - 0.19077 * Math.log10(cint - cuello) + 0.15456 * Math.log10(altura);
            if (sexo === 'mujer' && cad && (cint + cad) > cuello) D = 1.29579 - 0.35004 * Math.log10(cint + cad - cuello) + 0.22100 * Math.log10(altura);
            if (D && D > 0.9 && D < 1.10) out.grasa.push({ metodo: 'Navy (solo cinta)', pct: 495 / D - 450, margen: '±3,5 puntos aprox.' });
        }
        out.grasa = out.grasa.filter(x => x.pct > 1 && x.pct < 60);
        const principal = out.grasa[0];
        if (principal && peso && altura) {
            out.masaGrasa = peso * principal.pct / 100;
            out.masaLibre = peso - out.masaGrasa;
            out.ffmi = out.masaLibre / Math.pow(altura / 100, 2);
            out.grasaPrincipal = principal;
        }
        // Somatotipo Heath-Carter (10 medidas).
        const hum = g('diametros.humeroCm'), fem = g('diametros.femurCm');
        const brazoF = g('perimetros.brazoFlexionadoDCm'), pant = g('perimetros.pantorrillaCm');
        if (altura && peso && hum && fem && brazoF && pant && pl('tricepsMm') && pl('subescapularMm') && pl('supraespinalMm') && pl('pantorrillaMedialMm')) {
            const X = (pl('tricepsMm') + pl('subescapularMm') + pl('supraespinalMm')) * 170.18 / altura;
            const endo = -0.7182 + 0.1451 * X - 0.00068 * X * X + 0.0000014 * X * X * X;
            const brazoCorr = brazoF - pl('tricepsMm') / 10;
            const pantCorr = pant - pl('pantorrillaMedialMm') / 10;
            const meso = 0.858 * hum + 0.601 * fem + 0.188 * brazoCorr + 0.161 * pantCorr - 0.131 * altura + 4.5;
            const hwr = altura / Math.cbrt(peso);
            const ecto = hwr >= 40.75 ? 0.732 * hwr - 28.58 : (hwr > 38.25 ? 0.463 * hwr - 17.63 : 0.1);
            out.somatotipo = { endo, meso, ecto };
        }
        return out;
    }
    anthroFmt(v, dec = 1) {
        if (v == null || !isFinite(v)) return '—';
        return v.toFixed(dec).replace('.', ',');
    }
    async anthroLoadGuides() {
        if (window.ANTHRO_GUIDES) return window.ANTHRO_GUIDES;
        if (!this._anthroGuidesPromise) {
            this._anthroGuidesPromise = new Promise((resolve, reject) => {
                const sc = document.createElement('script');
                sc.src = './antropometria-guias.js';
                sc.onload = () => resolve(window.ANTHRO_GUIDES || {});
                sc.onerror = reject;
                document.head.appendChild(sc);
            });
        }
        return this._anthroGuidesPromise;
    }
    async anthroShowGuide(key, title) {
        const guides = await this.anthroLoadGuides().catch(() => ({}));
        const src = guides[key];
        let modal = document.getElementById('anthro-guide-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'anthro-guide-modal';
            modal.className = 'anthro-guide-modal hidden';
            modal.innerHTML = '<div class="anthro-guide-backdrop" onclick="app.anthroCloseGuide()"></div><div class="anthro-guide-box" role="dialog" aria-modal="true"><div class="flex items-center justify-between gap-3 mb-2"><h3 id="anthro-guide-title" class="font-black"></h3><button type="button" class="btn-icono px-3 text-xl font-black" aria-label="Cerrar" onclick="app.anthroCloseGuide()">✕</button></div><div id="anthro-guide-body"></div></div>';
            document.body.appendChild(modal);
        }
        document.getElementById('anthro-guide-title').textContent = title || 'Dónde medirse';
        document.getElementById('anthro-guide-body').innerHTML = src
            ? `<img src="${src}" alt="${escapeHtml(title || 'Guía de medición')}" class="anthro-guide-img">`
            : '<p class="text-sm text-zinc-400">No se pudo cargar la guía. Revisa la conexión y vuelve a intentarlo.</p>';
        modal.classList.remove('hidden');
    }
    anthroCloseGuide() { document.getElementById('anthro-guide-modal')?.classList.add('hidden'); }
    anthroChartSVG(metric) {
        const list = [...(this.data.antropometria || [])].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
        const series = {
            peso: { label: 'Peso (kg)', color: '#5da400', val: m => this.anthroGet(m, 'basicas.pesoKg') },
            suma6: { label: 'Σ6 pliegues (mm)', color: '#18181b', val: m => this.anthroCalc(m).suma6 || null },
            cintura: { label: 'Cintura ombligo (cm)', color: '#b45309', val: m => this.anthroGet(m, 'perimetros.cinturaOmbligoCm') },
            brazo: { label: 'Brazo flexionado lanzador (cm)', color: '#0369a1', val: m => this.anthroGet(m, this.data.antropometriaPerfil?.manoLanzadora === 'izquierda' ? 'perimetros.brazoFlexionadoICm' : 'perimetros.brazoFlexionadoDCm') },
        };
        const s = series[metric] || series.peso;
        const pts = list.map(m => ({ fecha: m.fecha, v: s.val(m) })).filter(p => p.v != null);
        if (pts.length < 2) return '<p class="text-xs text-zinc-500">Con dos mediciones o más aquí verás tu evolución. Sin objetivos de peso ni comparaciones con otros: solo tu tendencia.</p>';
        const W = 640, H = 220, P = 34;
        const vs = pts.map(p => p.v);
        let min = Math.min(...vs), max = Math.max(...vs);
        if (max - min < 1) { max += 0.5; min -= 0.5; }
        const x = i => P + i * (W - 2 * P) / (pts.length - 1);
        const y = v => H - P - (v - min) / (max - min) * (H - 2 * P);
        const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
        const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="5" fill="${s.color}"><title>${escapeHtml(p.fecha)}: ${this.anthroFmt(p.v)}</title></circle>`).join('');
        const labels = pts.map((p, i) => (i === 0 || i === pts.length - 1 || pts.length <= 6)
            ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="currentColor">${escapeHtml(String(p.fecha).slice(5))}</text>` : '').join('');
        return `<svg viewBox="0 0 ${W} ${H}" class="anthro-chart" role="img" aria-label="Evolución de ${escapeHtml(s.label)}">
            <line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="currentColor" opacity="0.25"/>
            <polyline points="${line}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
            ${dots}${labels}
            <text x="${x(pts.length - 1)}" y="${Math.max(14, y(pts[pts.length - 1].v) - 10)}" text-anchor="middle" font-size="13" font-weight="800" fill="${s.color}">${this.anthroFmt(pts[pts.length - 1].v)}</text>
        </svg><p class="text-[11px] text-zinc-500">${escapeHtml(s.label)} · cada punto es una medición fechada.</p>`;
    }
    renderAnthropometry() {
        const root = document.getElementById('anthro-root');
        if (!root) return;
        const list = [...(this.data.antropometria || [])].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        const latest = list[0] || null;
        const calc = latest ? this.anthroCalc(latest) : {};
        const perfil = this.data.antropometriaPerfil || {};
        const metric = this._anthroMetric || 'peso';
        const card = (label, val, sub) => `<div class="anthro-stat"><span>${label}</span><strong>${val}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
        const summary = latest ? `<div class="anthro-summary">
            <p class="anthro-kicker">Última medición · ${escapeHtml(latest.fecha)}</p>
            <div class="anthro-grid">
                ${card('Peso', this.anthroGet(latest, 'basicas.pesoKg') ? this.anthroFmt(this.anthroGet(latest, 'basicas.pesoKg')) + ' kg' : '—')}
                ${card('Σ6 pliegues', calc.suma6 ? this.anthroFmt(calc.suma6, 0) + ' mm' : '—', calc.suma6 ? 'lo que seguimos en el tiempo' : 'sin pliegues todavía')}
                ${card('Envergadura', this.anthroGet(latest, 'basicas.envergaduraCm') ? this.anthroFmt(this.anthroGet(latest, 'basicas.envergaduraCm'), 0) + ' cm' : '—', calc.envDif != null ? (calc.envDif >= 0 ? '+' : '') + this.anthroFmt(calc.envDif) + ' cm sobre tu altura' : '')}
                ${card('Somatotipo', calc.somatotipo ? `${this.anthroFmt(calc.somatotipo.endo)}–${this.anthroFmt(calc.somatotipo.meso)}–${this.anthroFmt(calc.somatotipo.ecto)}` : '—', calc.somatotipo ? 'endo · meso · ecto' : 'faltan pliegues/diámetros')}
            </div>
            <p class="text-xs mt-3 opacity-80">El % de grasa es una estimación, no una medida: según la ecuación puede variar varios puntos con los mismos datos. Por eso seguimos la suma de pliegues y los perímetros, y el % va siempre con su método al lado.</p>
        </div>` : `<div class="solid-card p-6"><h3 class="font-black mb-1">Aún no hay mediciones</h3><p class="text-sm text-zinc-400">Empieza con cinta y báscula: peso, altura, envergadura y los perímetros que puedas. Solo la fecha es obligatoria; rellena lo que tengas y la app calcula únicamente lo que tus datos permiten.</p></div>`;
        const indices = latest ? `<div class="solid-card p-6"><h3 class="font-black mb-3">Proporciones e índices</h3><div class="anthro-grid">
            ${card('IMC', this.anthroFmt(calc.imc), 'no distingue músculo de grasa')}
            ${card('Índice ponderal', this.anthroFmt(calc.rohrer), 'peso / altura³')}
            ${card('Envergadura / altura', calc.envRel ? this.anthroFmt(calc.envRel) + ' %' : '—')}
            ${card('Índice córmico', calc.cormico ? this.anthroFmt(calc.cormico) + ' %' : '—', 'tronco / altura')}
            ${card('Pierna estimada', calc.piernaEst ? this.anthroFmt(calc.piernaEst) + ' cm' : '—', 'altura − sentado')}
            ${card('Cintura / altura', this.anthroFmt(calc.cinturaAltura, 2))}
            ${card('Asimetría brazo', calc.asimBrazo != null ? (calc.asimBrazo >= 0 ? '+' : '') + this.anthroFmt(calc.asimBrazo) + ' %' : '—', 'derecho frente a izquierdo')}
            ${card('Asimetría antebrazo', calc.asimAntebrazo != null ? (calc.asimAntebrazo >= 0 ? '+' : '') + this.anthroFmt(calc.asimAntebrazo) + ' %' : '—', 'derecho frente a izquierdo')}
        </div>
        ${calc.grasa?.length ? `<h4 class="font-black mt-5 mb-2">Composición estimada</h4>${calc.grasa.map(gr => `<div class="anthro-row"><span>${escapeHtml(gr.metodo)}<small>${escapeHtml(gr.margen)}</small></span><strong>${this.anthroFmt(gr.pct)} %</strong></div>`).join('')}
        ${calc.masaLibre ? `<div class="anthro-row"><span>Masa libre de grasa / FFMI<small>hereda el error del % principal (${escapeHtml(calc.grasaPrincipal.metodo)})</small></span><strong>${this.anthroFmt(calc.masaLibre)} kg · ${this.anthroFmt(calc.ffmi)}</strong></div>` : ''}` : '<p class="text-xs text-zinc-500 mt-3">Para estimar % de grasa hace falta tu sexo en el perfil de abajo y, según el método, pliegues o cuello + cintura + altura.</p>'}
        </div>` : '';
        const chart = latest ? `<div class="solid-card p-6"><div class="flex items-center justify-between gap-3 mb-2"><h3 class="font-black">Evolución</h3>
            <select aria-label="Métrica de evolución" onchange="app._anthroMetric=this.value; app.renderAnthropometry()" class="px-3 py-2 text-xs font-bold rounded-lg">
                ${[['peso', 'Peso'], ['suma6', 'Σ6 pliegues'], ['cintura', 'Cintura'], ['brazo', 'Brazo lanzador']].map(([v, l]) => `<option value="${v}" ${metric === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select></div>${this.anthroChartSVG(metric)}</div>` : '';
        const groupsHTML = this.anthroFields().map(gr => `<fieldset class="anthro-group"><legend>${escapeHtml(gr.group)}</legend>
            <div class="flex items-start justify-between gap-3"><p class="text-xs text-zinc-500">${escapeHtml(gr.hint)}</p>
            <button type="button" class="anthro-guide-btn" onclick="app.anthroShowGuide('${gr.guide}', 'Dónde medirse: ${escapeHtml(gr.group)}')">Ver guía</button></div>
            <div class="anthro-form-grid">${gr.fields.map(([path, label, unit, how, guide]) => `<label class="anthro-field"><span>${escapeHtml(label)} <small>(${unit})</small></span>
                <input type="number" inputmode="decimal" step="0.1" min="0" data-anthro-field="${path}" placeholder="—">
                <small>${escapeHtml(how)}${guide ? ` <button type="button" class="anthro-inline-guide" onclick="event.preventDefault(); app.anthroShowGuide('${guide}', 'Dónde medirse: ${escapeHtml(label)}')">Ver imagen</button>` : ''}</small></label>`).join('')}
            </div></fieldset>`).join('');
        const editing = this._anthroEditingId ? list.find(m => m.id === this._anthroEditingId) : null;
        const form = `<form id="anthro-form" class="solid-card p-6" onsubmit="event.preventDefault(); app.saveAnthropometry()">
            <h3 class="font-black mb-1">${editing ? 'Editar medición' : 'Nueva medición'}</h3>
            <p class="text-xs text-zinc-500 mb-4">Solo la fecha es obligatoria. Mídete por la mañana, en frío, siempre en el mismo orden; si puedes, dos veces y apunta la media.</p>
            <div class="anthro-form-grid">
                <label class="anthro-field"><span>Fecha</span><input type="date" id="anthro-fecha" required value="${escapeHtml(editing?.fecha || new Date().toISOString().split('T')[0])}"></label>
                <label class="anthro-field"><span>Sexo (para las ecuaciones)</span><select id="anthro-sexo"><option value="">Sin indicar</option><option value="hombre" ${perfil.sexo === 'hombre' ? 'selected' : ''}>Hombre</option><option value="mujer" ${perfil.sexo === 'mujer' ? 'selected' : ''}>Mujer</option></select><small>Solo se usa para elegir la ecuación de % de grasa.</small></label>
                <label class="anthro-field"><span>Fecha de nacimiento</span><input type="date" id="anthro-nacimiento" value="${escapeHtml(perfil.fechaNacimiento || '')}"><small>Para la edad exacta en cada medición.</small></label>
                <label class="anthro-field"><span>Mano lanzadora</span><select id="anthro-mano"><option value="derecha" ${perfil.manoLanzadora !== 'izquierda' ? 'selected' : ''}>Derecha</option><option value="izquierda" ${perfil.manoLanzadora === 'izquierda' ? 'selected' : ''}>Izquierda</option></select></label>
                <label class="anthro-field"><span>¿Quién te midió?</span><select id="anthro-medido-por"><option value="yo">Yo</option><option value="otra persona">Otra persona</option></select><small>Cambiar de medidor puede mover los pliegues más que un mes de entrenamiento.</small></label>
                <label class="anthro-field"><span>Notas</span><input type="text" id="anthro-notas" placeholder="Opcional" value="${escapeHtml(editing?.notas || '')}"></label>
            </div>
            ${groupsHTML}
            <div class="flex flex-wrap gap-2 mt-4">
                <button type="submit" class="px-5 py-3 min-h-[48px] bg-amber-500 hover:bg-amber-400 text-black text-sm font-black rounded-xl">${editing ? 'Guardar cambios' : 'Guardar medición'}</button>
                ${editing ? '<button type="button" onclick="app._anthroEditingId=null; app.renderAnthropometry()" class="px-4 py-3 min-h-[48px] bg-zinc-800 text-white text-sm font-bold rounded-xl border border-zinc-700">Cancelar edición</button>' : ''}
            </div>
        </form>`;
        const history = list.length ? `<div class="solid-card p-6"><h3 class="font-black mb-3">Historial de mediciones</h3>${list.map(m => {
            const c = this.anthroCalc(m);
            const bits = [];
            if (this.anthroGet(m, 'basicas.pesoKg')) bits.push(this.anthroFmt(this.anthroGet(m, 'basicas.pesoKg')) + ' kg');
            if (c.suma6) bits.push('Σ6 ' + this.anthroFmt(c.suma6, 0) + ' mm');
            if (this.anthroGet(m, 'perimetros.cinturaOmbligoCm')) bits.push('cintura ' + this.anthroFmt(this.anthroGet(m, 'perimetros.cinturaOmbligoCm')) + ' cm');
            return `<div class="anthro-row"><span><strong>${escapeHtml(m.fecha)}</strong><small>${escapeHtml(bits.join(' · ') || 'Sin medidas')}${m.notas ? ' · ' + escapeHtml(m.notas) : ''}</small></span>
                <span class="flex gap-2"><button type="button" class="anthro-mini-btn" onclick="app.editAnthropometry('${escapeHtml(m.id)}')">Editar</button>
                <button type="button" class="anthro-mini-btn" onclick="app.deleteAnthropometry('${escapeHtml(m.id)}')">Borrar</button></span></div>`;
        }).join('')}</div>` : '';
        root.innerHTML = `<div class="solid-card p-6"><h2 class="text-lg font-bold mb-1 flex items-center gap-2"><i data-lucide="ruler" class="w-5 h-5"></i> Antropometría</h2>
            <p class="text-xs text-zinc-400">Tus medidas y cómo cambian con la temporada. No hay un cuerpo ideal de jabalinista: esto es contexto y evolución, nunca un objetivo ni una comparación con otros. Nada de esto sale en el Top.</p></div>
            ${summary}${chart}${indices}${form}${history}`;
        if (editing) {
            root.querySelectorAll('[data-anthro-field]').forEach(inp => {
                const v = this.anthroGet(editing, inp.dataset.anthroField);
                if (v != null) inp.value = v;
            });
            const mp = document.getElementById('anthro-medido-por');
            if (mp && editing.contexto?.medidoPor) mp.value = editing.contexto.medidoPor;
        }
        safeCreateIcons();
    }
    editAnthropometry(id) {
        this._anthroEditingId = id;
        this.renderAnthropometry();
        document.getElementById('anthro-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    async deleteAnthropometry(id) {
        const ok = await this.showConfirm({ title: '¿Borrar medición?', message: 'Se eliminará esta medición de tu historial. No se puede deshacer.', confirmText: 'Borrar', danger: true });
        if (!ok) return;
        this.data.antropometria = (this.data.antropometria || []).filter(m => m.id !== id);
        if (this._anthroEditingId === id) this._anthroEditingId = null;
        await this.saveToCloud();
        this.renderAnthropometry();
        this.renderBackupCounts();
        this.showToast('Medición borrada', 'success');
    }
    async saveAnthropometry() {
        const fecha = document.getElementById('anthro-fecha')?.value;
        if (!fecha) { this.showToast('Pon la fecha de la medición.', 'error'); return; }
        const rec = { id: this._anthroEditingId || ('anthro-' + Date.now()), fecha, notas: document.getElementById('anthro-notas')?.value.trim() || '',
            basicas: {}, longitudes: {}, perimetros: {}, pliegues: {}, diametros: {},
            contexto: { medidoPor: document.getElementById('anthro-medido-por')?.value || 'yo', protocoloVersion: 1 } };
        let count = 0;
        document.querySelectorAll('[data-anthro-field]').forEach(inp => {
            const v = parseFloat(String(inp.value).replace(',', '.'));
            if (!isFinite(v) || v <= 0) return;
            const [group, key] = inp.dataset.anthroField.split('.');
            rec[group][key] = v;
            count++;
        });
        if (!count) { this.showToast('Apunta al menos una medida.', 'error'); return; }
        this.data.antropometriaPerfil = {
            sexo: document.getElementById('anthro-sexo')?.value || '',
            fechaNacimiento: document.getElementById('anthro-nacimiento')?.value || '',
            manoLanzadora: document.getElementById('anthro-mano')?.value || 'derecha',
        };
        const list = (this.data.antropometria || []).filter(m => m.id !== rec.id);
        list.push(rec);
        list.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
        this.data.antropometria = list;
        this._anthroEditingId = null;
        // Solo la medicion mas reciente puede actualizar el peso de Rangos,
        // y solo si Victor lo confirma; una antigua nunca lo sobrescribe.
        const isLatest = list[0] && list[0].id === rec.id;
        const peso = rec.basicas.pesoKg;
        if (isLatest && peso && Math.abs(peso - (this.data.bodyWeight || 0)) > 0.01) {
            const ok = await this.showConfirm({ title: 'Actualizar peso corporal', message: `Esta es tu medición más reciente (${peso} kg). ¿Actualizo también el peso corporal que usan los Rangos? Ahora es ${this.data.bodyWeight || 75} kg.`, confirmText: 'Actualizar peso' });
            if (ok) {
                this.data.bodyWeight = peso;
                const bw = document.getElementById('gym-bodyweight-input');
                if (bw) bw.value = peso;
            }
        }
        await this.saveToCloud();
        this.renderAnthropometry();
        this.renderBackupCounts();
        this.showToast('Medición guardada', 'success');
    }

    renderAll() {
        const statEsp = document.getElementById('stat-esp');
        const statLanz = document.getElementById('stat-lanz-count');
        const statComp = document.getElementById('stat-comp');
        const statPb = document.getElementById('stat-pb-count');

        if (statEsp) statEsp.textContent = this.data.especifico.length;
        if (statLanz) statLanz.textContent = this.data.tests.length;
        if (statComp) statComp.textContent = this.data.competiciones.length;

        const pbs = this.computePBs();
        if (statPb) statPb.textContent = Object.keys(pbs).length;

        this.renderConsistencyHeatmap();
        this.renderWeeklySummary();
        this.renderCatalogoDropdowns();
        this.renderCustomRoutinesDropdown();
        this.renderOlympicRanks();
        this.renderGymTopGlobal();
        this.renderEspecificoList();
        this.renderGymList();
        this.renderRMConfig();
        this.renderTestsList();
        this.renderCompeticionesList();
        this.renderPBSummary(pbs);
        this.renderBackupCounts();
        this.renderAnthropometry();
        // 4.29: la guia refleja fase en trabajo/notas tras cargar o
        // importar (si su asset aun no esta, renderGuia lo pide).
        this.renderGuia();
        this.renderCharts();

        safeCreateIcons();
    }

    // RONDA 4: conteos de la pestana Copia de seguridad (PLAN-V4 §3.4).
    renderBackupCounts() {
        // RONDA 4.6: la marca de version y el estado de los avisos viven
        // en Copia de seguridad; se refrescan con los conteos.
        this.updateAppVersionLabel();
        this.updateRestNotifButton();
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('backup-count-especifico', this.data.especifico.length);
        set('backup-count-gym', this.data.gym.length);
        set('backup-count-tests', this.data.tests.length);
        set('backup-count-competiciones', this.data.competiciones.length);
        set('backup-count-ejercicios', this.data.ejerciciosCatalogo.length);
        set('backup-count-pb', Object.keys(this.computePBs()).length);
        set('backup-count-antropometria', (this.data.antropometria || []).length);
    }

    renderEspecificoList() {
        const c = document.getElementById('lista-especifico');
        if (!c) return;
        // RONDA 4.3: opciones del filtro de disciplina (disciplinas reales).
        const discSel = document.getElementById('filter-esp-disciplina');
        if (discSel) {
            const discs = [...new Set((this.data.especifico || []).map(x => x.disciplina).filter(Boolean))].sort();
            const cur = this.espFilterDisc || 'todas';
            discSel.innerHTML = '<option value="todas">Todas las disciplinas</option>' + discs.map(d => `<option value="${escapeHtml(d)}" ${d === cur ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('');
        }
        const all = this.data.especifico || [];
        let items = this.filterItems(all, this.filters.especifico, ['disciplina', 'contenido', 'notas', 'fecha', 'tipo', 'foco']);
        if (this.espFilterDisc && this.espFilterDisc !== 'todas') items = items.filter(x => x.disciplina === this.espFilterDisc);
        if (this.espFilterWeek && this.espFilterWeek !== 'todas') items = items.filter(x => espInWeek(x.fecha, this.espFilterWeek));
        // RONDA 4.3: estadisticas simples del filtro actual.
        const statsEl = document.getElementById('esp-stats');
        if (statsEl) {
            const rpes = items.map(x => parseFloat(x.rpe)).filter(v => !isNaN(v));
            const mins = items.reduce((a, x) => a + (parseFloat(x.duracionMin) || 0), 0);
            const rpeMedio = rpes.length ? (rpes.reduce((a, b) => a + b, 0) / rpes.length).toFixed(1) : '--';
            const stat = (label, val) => `<div class="bg-[#1f1f23] rounded-lg border border-zinc-800 py-2.5 px-2"><div class="text-base font-black text-white">${val}</div><div class="text-[10px] uppercase font-bold text-zinc-500">${label}</div></div>`;
            statsEl.innerHTML = stat('Sesiones', items.length) + stat('RPE medio', rpeMedio) + stat('Minutos', mins > 0 ? mins : '--');
        }
        if(!all.length) return c.innerHTML = this.emptyStateHTML('Aún no hay sesiones específicas. Registra la primera con el formulario o desde la guía técnica.', 'Ir al formulario', "app.switchEspView('registrar')");
        if(!items.length) return c.innerHTML = this.emptyStateHTML('Nada coincide con esos filtros.', 'Limpiar filtros', "app.setEspFilterDisc('todas'); app.setEspFilterWeek('todas'); document.getElementById('filter-especifico').value=''; app.setFilter('especifico','')", 'search-x', 'Sin resultados');
        c.innerHTML = items.map(item => {
            const chips = [];
            // 4.29: sesion registrada desde la guia tecnica.
            if (item.guia) {
                const meta = guiaDisciplinaMeta(item.guia.disciplinaId);
                const faseNombre = item.guia.faseNombre || item.foco || item.guia.faseId || '';
                chips.push(`Guía · ${escapeHtml(meta ? meta.nombreCorto : item.guia.disciplinaId || '')}${faseNombre ? ' · ' + escapeHtml(faseNombre) : ''}`);
                const sens = GUIA_SENSACIONES.find(s => s.id === item.guia.sensacion);
                if (sens) chips.push(`Sensación: ${sens.etiqueta}`);
            }
            if (item.tipo) chips.push(escapeHtml(item.tipo));
            if (item.duracionMin) chips.push(`${item.duracionMin} min`);
            if (item.foco) chips.push(`Foco: ${escapeHtml(item.foco)}`);
            if (item.viento) chips.push(`Viento ${escapeHtml(item.viento)}`);
            if (item.clima) chips.push(escapeHtml(item.clima));
            const body = (item.calentamiento || item.principal || item.vuelta)
                ? ['calentamiento', 'principal', 'vuelta'].filter(k => item[k]).map(k => `<p class="text-sm text-zinc-300 whitespace-pre-line"><span class="text-[10px] uppercase font-bold text-zinc-500">${k === 'principal' ? 'Parte principal' : k === 'vuelta' ? 'Vuelta a la calma' : 'Calentamiento'}: </span>${escapeHtml(item[k])}</p>`).join('')
                : `<p class="text-sm text-zinc-300 whitespace-pre-line">${escapeHtml(item.contenido)}</p>`;
            return `
            <div class="bg-[#1f1f23] p-4 rounded-lg border border-zinc-800/60 flex justify-between items-start">
                <div>
                    <div class="flex gap-2 items-center mb-1.5 flex-wrap">
                        <span class="text-xs font-bold text-amber-500 uppercase">${escapeHtml(item.disciplina)}</span>
                        <span class="text-xs text-zinc-500 border-l border-zinc-700 pl-2">${item.fecha}</span>
                        <span class="text-xs text-zinc-500">RPE ${escapeHtml(item.rpe)}</span>
                    </div>
                    ${chips.length ? `<p class="text-[11px] text-zinc-400 mb-2">${chips.join(' · ')}</p>` : ''}
                    ${body}
                    ${item.notas ? `<p class="text-xs text-zinc-500 italic mt-2 flex items-center gap-1"><i data-lucide="message-square" class="w-3 h-3"></i> ${escapeHtml(item.notas)}</p>` : ''}
                </div>
                <div class="flex items-start gap-1 shrink-0">
                    <button onclick="app.editItem('especifico', '${item.id}')" class="text-xs text-amber-500 hover:text-amber-400 p-2" title="Editar sesión" aria-label="Editar sesión"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                    <button onclick="app.deleteItem('especifico', '${item.id}')" class="text-xs text-red-500 hover:text-red-400 p-2" title="Eliminar sesión" aria-label="Eliminar sesión"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                </div>
            </div>
        `;}).join('');
    }

    renderGymList() {
        const c = document.getElementById('lista-gym');
        if (!c) return;
        const items = this.filterItems(this.data.gym, this.filters.gym, ['nombre', 'fecha', 'ejercicios']);
        if(!this.data.gym.length) return c.innerHTML = this.emptyStateHTML('Pulsa «Empezar Entrenamiento» para registrar la primera.', 'Empezar entrenamiento', "app.switchGymView('entrenar')", 'dumbbell', 'Aún no hay sesiones de gimnasio');
        if(!items.length) return c.innerHTML = this.emptyStateHTML('Nada coincide con esa búsqueda.', 'Limpiar búsqueda', "document.getElementById('filter-gym').value=''; app.setFilter('gym','')", 'search-x', 'Sin resultados');
        c.innerHTML = items.map(item => {
            // RONDA 4.1 (bug 3): defensa con ?. por si una sesion importada
            // viene sin `ejercicios` o una serie sin `series`.
            const vol = item.volumenTotal || (item.ejercicios || []).reduce((acc, ej) => acc + (ej.series || []).reduce((sAcc, s) => sAcc + ((parseFloat(s.kg) || 0) * (parseInt(s.reps) || 0)), 0), 0);
            const timeTot = item.tiempoTotal || (item.ejercicios || []).reduce((acc, ej) => acc + (ej.series || []).reduce((sAcc, s) => sAcc + (isTimeSeries(s) ? parseFloat(s.tiempoSeg) || 0 : 0), 0), 0);
            return `
            <div class="bg-[#1f1f23] p-5 rounded-lg border border-zinc-800/60">
                <div class="flex justify-between items-center mb-4">
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h4 class="font-bold text-base text-white">${escapeHtml(item.nombre)}</h4>
                            <span class="text-[10px] font-bold bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded border border-amber-500/20">${Math.round(vol).toLocaleString()} kg totales</span>
                            ${item.duracion ? `<span class="text-[10px] font-semibold bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded">⏱ ${item.duracion}</span>` : ''}
                            ${timeTot > 0 ? `<span class="set-tag-time text-[10px] px-2 py-0.5 rounded border">⏱ ${fmtMMSS(timeTot)} tiempo</span>` : ''}
                        </div>
                        <span class="text-[11px] text-zinc-500">${item.fecha}</span>
                    </div>
                    <div class="flex items-start gap-1 shrink-0">
                        <button onclick="app.editItem('gym', '${item.id}')" class="text-xs text-amber-500 hover:text-amber-400 p-2" title="Editar sesión" aria-label="Editar sesión de gimnasio"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                        <button onclick="app.deleteItem('gym', '${item.id}')" class="text-xs text-red-500 hover:text-red-400 p-2" title="Eliminar sesión" aria-label="Eliminar sesión de gimnasio"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    ${(item.ejercicios || []).map(ej => `
                        <div class="bg-[#121215] p-3 rounded-lg border border-zinc-800">
                            <span class="text-xs font-bold text-amber-500 block mb-2">${escapeHtml(ej.ejercicio)}</span>
                            <div class="space-y-1">
                                ${(ej.series || []).map((s, i) => {
                                    // RONDA 4.1 (P0-5): W en voltio con texto
                                    // tinta, F en --danger con fondo suave.
                                    const tag = s.type === 'warmup' ? '<span class="set-tag-w">[W]</span>' : (s.type === 'failure' ? '<span class="set-tag-f">[F]</span>' : '');
                                    const val = isTimeSeries(s) ? fmtMMSS(s.tiempoSeg) : `${s.kg} kg × ${s.reps} reps`;
                                    return `
                                    <div class="text-[11px] text-zinc-400 flex justify-between bg-[#1a1a1f] px-2 py-1 rounded">
                                        <span>Serie ${i+1} ${tag} ${s.done ? '✓' : ''}</span>
                                        <span class="text-zinc-200 font-semibold">${val}</span>
                                    </div>
                                `;}).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;}).join('');
    }

    renderRMConfig() {
        const c = document.getElementById('rm-config-list');
        if (!c) return;
        c.innerHTML = this.data.ejerciciosCatalogo.map(ej => {
            const best = this.getBest1RMForExercise(ej);
            return `
            <div class="bg-[#1f1f23] p-3 rounded-lg flex justify-between items-center border border-zinc-800">
                <span class="text-sm font-semibold text-zinc-300 truncate max-w-[150px]">${ej}</span>
                <div class="flex gap-3 items-center">
                    <span class="text-sm text-amber-500 font-black">${best > 0 ? best+' kg' : '--'}</span>
                    <button onclick="app.editarRM('${ej}')" class="text-[10px] font-bold bg-zinc-800 px-2.5 py-1 rounded flex items-center gap-1 hover:bg-zinc-700 transition">
                        <i data-lucide="edit-3" class="w-3 h-3"></i> Editar
                    </button>
                </div>
            </div>
        `;}).join('');
    }


    renderTestsList() {
        const c = document.getElementById('lista-tests');
        if (!c) return;
        const items = this.filterItems(this.data.tests, this.filters.tests, ['ejercicio', 'subtipo', 'fecha', 'resultado', 'notas']);
        if(!this.data.tests.length) return c.innerHTML = this.emptyStateHTML('Aún no hay tests registrados. Registra el primero con el formulario de arriba.', 'Ir al formulario', "document.getElementById('form-test-lanz').scrollIntoView({behavior:'smooth'})");
        if(!items.length) return c.innerHTML = this.emptyStateHTML('Nada coincide con esa búsqueda.', 'Limpiar búsqueda', "document.getElementById('filter-tests').value=''; app.setFilter('tests','')", 'search-x', 'Sin resultados');
        c.innerHTML = items.map(item => `
            <div class="bg-[#1f1f23] p-4 rounded-lg border border-zinc-800 flex justify-between items-center">
                <div>
                    <span class="text-[10px] text-zinc-500 font-medium">${item.fecha} - ${item.tipo === 'gimnasio' ? (item.verificado === true ? '✓ 1RM REAL VERIFICADO' : 'FUERZA (1RM ESTIMADO)') : 'LANZAMIENTOS / CAMPO'}</span>
                    <h4 class="text-sm font-bold text-white mt-1">${item.tipo === 'gimnasio' ? escapeHtml(item.ejercicio) : escapeHtml(item.subtipo)}</h4>
                    <p class="text-sm text-amber-500 font-extrabold mt-0.5">${item.tipo === 'gimnasio'?`${item.resultado} kg`:`${item.resultado} m`}</p>
                    ${item.notas ? `<p class="text-xs text-zinc-400 mt-1">${escapeHtml(item.notas)}</p>` : ''}
                    ${item.tipo === 'lanzamientos' ? `<p class="text-[10px] text-zinc-500 mt-1.5 leading-tight">Promedio: ${item.promedio}m <br> Intentos: ${(Array.isArray(item.intentos) ? item.intentos : []).join(', ')}</p>` : ''}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button onclick="app.editItem('tests', '${item.id}')" class="text-xs text-amber-500 hover:text-amber-400 p-2" title="Editar test" aria-label="Editar test"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                    <button onclick="app.deleteItem('tests', '${item.id}')" class="text-xs text-red-500 p-2" title="Eliminar test" aria-label="Eliminar test"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                </div>
            </div>
        `).join('');
    }

    renderCompeticionesList() {
        const c = document.getElementById('lista-competiciones');
        if (!c) return;
        const items = this.filterItems(this.data.competiciones, this.filters.competiciones, ['nombre', 'disciplina', 'resultado', 'fecha', 'notas']);
        // 4.31: tras repintar (p. ej. al teclear en el buscador) hay
        // que recrear los iconos Lucide o editar/borrar quedan invisibles.
        if(!this.data.competiciones.length) { c.innerHTML = this.emptyStateHTML('Aún no hay competiciones registradas. Registra la primera en «Registrar competición».', 'Registrar competición', "app.switchCompView('registrar')"); safeCreateIcons(); return; }
        if(!items.length) { c.innerHTML = this.emptyStateHTML('Nada coincide con esa búsqueda.', 'Limpiar búsqueda', "document.getElementById('filter-competiciones').value=''; app.setFilter('competiciones','')", 'search-x', 'Sin resultados'); safeCreateIcons(); return; }
        c.innerHTML = items.map(item => `
            <div class="bg-[#1f1f23] p-5 rounded-lg border border-zinc-800 flex justify-between items-start">
                <div class="w-full">
                    <div class="flex flex-wrap items-center gap-2 mb-2">
                        <span class="text-xs font-bold text-amber-500 uppercase">${escapeHtml(item.disciplina)}</span> 
                        <span class="text-[11px] text-zinc-500 border-l border-zinc-700 pl-2">${item.fecha}</span>
                        ${item.viento ? `<span class="text-[10px] font-bold text-cyan-400 bg-cyan-950/40 px-2 py-0.5 rounded ml-2 border border-cyan-900/50">Viento: ${escapeHtml(item.viento)} m/s</span>` : ''}
                    </div>
                    
                    <div class="flex justify-between items-start w-full">
                        <div>
                            <h4 class="text-base font-bold text-white leading-none">${escapeHtml(item.nombre)}</h4>
                            <p class="text-2xl font-black text-amber-400 mt-2">${escapeHtml(item.resultado)}</p>
                            ${item.notas ? `<p class="text-xs text-zinc-400 mt-1 flex items-center gap-1"><i data-lucide="info" class="w-3 h-3"></i> ${escapeHtml(item.notas)}</p>` : ''}
                        </div>
                        <div class="flex items-start gap-1 shrink-0">
                            <button onclick="app.editItem('competiciones', '${item.id}')" class="text-xs text-amber-500 hover:text-amber-400 p-2" title="Editar competición" aria-label="Editar competición"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                            <button onclick="app.deleteItem('competiciones', '${item.id}')" class="text-xs text-red-500 p-2 hover:bg-red-500/10 rounded" title="Eliminar competición" aria-label="Eliminar competición"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                        </div>
                    </div>

                    ${item.intentos && item.intentos.length > 0 ? `
                        <div class="mt-3 bg-[#121215] p-2.5 rounded border border-zinc-800">
                            <span class="text-[10px] uppercase font-bold text-zinc-500 block mb-1">Intentos:</span>
                            <div class="flex flex-wrap gap-2 text-sm text-zinc-300">
                                ${item.intentos.map((int, i) => `<span><span class="text-zinc-600 text-[10px]">#${i+1}</span> ${escapeHtml(int)}</span>`).join('<span class="text-zinc-700">|</span>')}
                            </div>
                        </div>
                    ` : ''}

                    ${item.progresion ? `
                        <div class="mt-3 bg-[#121215] p-2.5 rounded border border-zinc-800">
                            <span class="text-[10px] uppercase font-bold text-zinc-500 block mb-1">Progresión:</span>
                            <p class="text-sm text-zinc-300 font-medium">${escapeHtml(item.progresion)}</p>
                        </div>
                    ` : ''}

                    ${item.combinadas ? `
                        <div class="mt-3 bg-[#121215] p-2.5 rounded border border-zinc-800">
                            <span class="text-[10px] uppercase font-bold text-zinc-500 block mb-1">Parciales Combinada:</span>
                            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                                ${Object.entries(item.combinadas).map(([k,v]) => `
                                    <div class="bg-[#1a1a1f] p-1.5 rounded text-center">
                                        <div class="text-[9px] text-zinc-500 uppercase font-bold truncate">${escapeHtml(k)}</div>
                                        <div class="text-xs text-amber-500 font-black">${escapeHtml(v)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}
                </div>
            </div>
        `).join('');
        safeCreateIcons();
    }

    renderPBSummary(pbs) {
        const c1 = document.getElementById('pb-summary-list'), c2 = document.getElementById('comp-pb-list');
        const allKeys = Object.keys(pbs);
        const q = (this.filters.dashboard || '').trim().toLowerCase();
        const keys = q ? allKeys.filter(k => k.toLowerCase().includes(q)) : allKeys;
        if(!keys.length) return [c1,c2].forEach(c => { if(c) c.innerHTML = this.emptyStateHTML(allKeys.length ? 'Nada coincide con esa búsqueda.' : 'Aún no hay marcas personales. Registra tests o competiciones para ver tus PB aquí.', null, null);});

        const html = keys.map(k => `
            <div class="flex justify-between items-center py-2.5 border-b border-zinc-800 last:border-0">
                <span class="text-sm font-medium text-zinc-300 uppercase">${escapeHtml(k)}</span>
                <span class="text-base font-black text-amber-500">${escapeHtml(pbs[k])}</span>
            </div>
        `).join('');
        if(c1) c1.innerHTML = html; if(c2) c2.innerHTML = html;
    }

    async updateRankingDropdown() {
        const tipoEl = document.getElementById('ranking-tipo');
        const subtipoSelect = document.getElementById('ranking-subtipo');
        if (!tipoEl || !subtipoSelect) return;

        const tipo = tipoEl.value;
        let options = [];

        if(tipo === 'competicion') {
            options = ['100m', '200m', '400m', '800m', '1500m', '60m vallas', '110m vallas', 'Longitud', 'Triple Salto', 'Altura', 'Pertiga', 'Peso', 'Disco', 'Jabalina', 'Martillo'];
        } else if(tipo === 'arcade') {
            options = ['100m Lisos', 'Lanzamiento de Jabalina', 'Salto de Longitud'];
        } else if(tipo === 'gimnasio') {
            const setGym = new Set(this.data.ejerciciosCatalogo);
            try {
                const qs = await getDocs(collection(db, "atletismo_users"));
                qs.forEach(docSnap => {
                    const d = docSnap.data();
                    d.gym?.forEach(s => s.ejercicios?.forEach(e => setGym.add(e.ejercicio)));
                });
            } catch(e) {}
            options = Array.from(setGym);
        } else if(tipo === 'test') {
            const setTests = new Set(this.data.ejerciciosCatalogo);
            try {
                const qs = await getDocs(collection(db, "atletismo_users"));
                qs.forEach(docSnap => {
                    const d = docSnap.data();
                    if(d.tests) d.tests.forEach(t => setTests.add(t.tipo === 'gimnasio' ? t.ejercicio : t.subtipo));
                });
            } catch(e) {}
            options = Array.from(setTests);
        }

        subtipoSelect.innerHTML = options.map(o => `<option value="${o}">${o}</option>`).join('');
        this.renderRankingTable();
    }

    async renderRankingTable() {
        const tipo = document.getElementById('ranking-tipo')?.value || 'competicion';
        const subtipo = document.getElementById('ranking-subtipo')?.value || '100m';
        const season = document.getElementById('ranking-temporada')?.value || 'todas'; 
        
        const tbody = document.getElementById('ranking-table-body');
        if (!tbody) return;
        tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-zinc-500">Cargando clasificación global...</td></tr>`;

        try {
            const qs = await getDocs(collection(db, "atletismo_users"));
            const rankingList = [];

            qs.forEach(docSnap => {
                const d = docSnap.data();
                if(!d.userId) return;

                const rawName = d.userName && d.userName.trim() !== "" ? d.userName : (d.userEmail ? d.userEmail.split('@')[0] : "Atleta");
                const uniqueId = d.userId.substring(0, 4).toUpperCase();
                const atleteName = d.userName && d.userName.trim() !== "" ? d.userName : `${rawName} #${uniqueId}`;

                if(tipo === 'competicion') {
                    if(d.competiciones) {
                        let comps = d.competiciones.filter(c => c.disciplina === subtipo && c.resultado && c.resultado.toString().trim() !== "");
                        
                        if (season !== 'todas') {
                            comps = comps.filter(c => c.fecha && c.fecha.substring(0, 4) === season);
                        }

                        if(comps.length > 0) {
                            const isTime = ['100m','200m','400m','800m','1500m','60m vallas','110m vallas'].includes(subtipo);
                            const best = comps.reduce((prev, curr) => {
                                const pVal = parseFloat(prev.resultado);
                                const cVal = parseFloat(curr.resultado);
                                if(isNaN(cVal)) return prev;
                                if(isNaN(pVal)) return curr;
                                if(isTime) return cVal < pVal ? curr : prev;
                                else return cVal > pVal ? curr : prev;
                            });
                            
                            if(best && best.resultado && !isNaN(parseFloat(best.resultado))) {
                                rankingList.push({ name: atleteName, score: best.resultado, numericScore: parseFloat(best.resultado), date: best.fecha || 'Sin fecha' });
                            }
                        }
                    }
                } else if(tipo === 'gimnasio') {
                    let best1RM = 0;
                    let bestLabel = '';
                    let bestDate = '';
                    d.gym?.forEach(ses => {
                        if (season !== 'todas' && (!ses.fecha || ses.fecha.substring(0, 4) !== season)) return;
                        ses.ejercicios?.forEach(e => {
                            if (e.ejercicio === subtipo) {
                                e.series?.forEach(s => {
                                    const kg = parseFloat(s.kg) || 0;
                                    const reps = parseInt(s.reps) || 0;
                                    const est = kg * (1 + 0.0333 * reps);
                                    if (est > best1RM) {
                                        best1RM = est;
                                        bestLabel = `${Math.round(est)} kg (1RM) · ${kg}kg×${reps}`;
                                        bestDate = ses.fecha || 'Sin fecha';
                                    }
                                });
                            }
                        });
                    });
                    if (best1RM > 0) {
                        rankingList.push({ name: atleteName, score: bestLabel, numericScore: best1RM, date: bestDate });
                    }
                } else if(tipo === 'arcade') {
                    if(season === 'todas') {
                        if(d.arcadeRecords && d.arcadeRecords[subtipo]) {
                            const val = parseFloat(d.arcadeRecords[subtipo]);
                            if(!isNaN(val)) {
                                rankingList.push({ name: atleteName, score: val, numericScore: val, date: 'Arcade Record' });
                            }
                        }
                    }
                } else if(tipo === 'test') {
                    if(d.tests) {
                        let testsFiltrados = d.tests.filter(t => (t.tipo === 'gimnasio' ? t.ejercicio : t.subtipo) === subtipo && t.resultado && t.resultado.toString().trim() !== "");
                        
                        if (season !== 'todas') {
                            testsFiltrados = testsFiltrados.filter(t => t.fecha && t.fecha.substring(0, 4) === season);
                        }

                        if(testsFiltrados.length > 0) {
                            const best = testsFiltrados.reduce((prev, curr) => {
                                const pVal = parseFloat(prev.resultado);
                                const cVal = parseFloat(curr.resultado);
                                if(isNaN(cVal)) return prev;
                                if(isNaN(pVal)) return curr;
                                return cVal > pVal ? curr : prev;
                            });
                            
                            if(best && best.resultado && !isNaN(parseFloat(best.resultado))) {
                                const unit = best.tipo === 'gimnasio' ? 'kg' : 'm';
                                rankingList.push({ name: atleteName, score: `${best.resultado} ${unit}`, numericScore: parseFloat(best.resultado), date: best.fecha || 'Sin fecha' });
                            }
                        }
                    }
                }
            });

            const isTime = ['100m','200m','400m','800m','1500m','60m vallas','110m vallas','100m Lisos'].includes(subtipo);
            rankingList.sort((a,b) => {
                return isTime ? a.numericScore - b.numericScore : b.numericScore - a.numericScore;
            });

            if(rankingList.length === 0) {
                let msj = season === 'todas' ? "No hay registros para esta prueba." : `Nadie ha registrado marcas en la temporada ${season}.`;
                return tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-zinc-500">${msj}</td></tr>`;
            }

            tbody.innerHTML = rankingList.map((item, idx) => {
                let medal = `<span class="text-zinc-500 font-bold">#${idx + 1}</span>`;
                if(idx === 0) medal = `<span class="text-xl">🥇</span>`;
                if(idx === 1) medal = `<span class="text-xl">🥈</span>`;
                if(idx === 2) medal = `<span class="text-xl">🥉</span>`;

                return `
                    <tr class="hover:bg-[#1a1a20] transition">
                        <td class="py-3 px-4 font-bold">${medal}</td>
                        <td class="py-3 px-4 text-white font-bold">${escapeHtml(item.name)}</td>
                        <td class="py-3 px-4 text-right text-amber-400 font-black text-base">${item.score}</td>
                        <td class="py-3 px-4 text-center text-xs text-zinc-500">${item.date}</td>
                    </tr>
                `;
            }).join('');

        } catch(e) {
            tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-red-400">Error al obtener ranking.</td></tr>`;
        }
    }

    renderCharts() {
        if (typeof Chart === 'undefined') return;
        // RONDA 4: rama de modo oscuro (PLAN-V4 §4.6). En oscuro la rejilla
        // y los ticks claros se pierden; se leen los tokens oscuros.
        const isDarkCharts = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        const chartTick = isDarkCharts ? '#a9b8a6' : '#84917f';
        const chartGrid = isDarkCharts ? '#2a352b' : '#d8ded2';
        const chartInk = isDarkCharts ? '#edf3ea' : '#4c5a50';
        Chart.defaults.color = chartInk;
        Chart.defaults.font.family = 'Barlow';

        // DASHBOARD 1: CARGA MENSUAL
        const ctxDashDoughnut = document.getElementById('dashDoughnutChart');
        if (ctxDashDoughnut && this.isChartVisible(ctxDashDoughnut)) {
            if (this.dashDoughnutInstance) this.dashDoughnutInstance.destroy();
            
            const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
            const conteoMeses = Array(12).fill(0);

            const contarActividad = (arr) => {
                if(!arr) return;
                arr.forEach(item => {
                    if(item.fecha) {
                        const m = new Date(item.fecha).getMonth();
                        if(!isNaN(m)) conteoMeses[m]++;
                    }
                });
            };

            contarActividad(this.data.gym);
            contarActividad(this.data.especifico);
            contarActividad(this.data.tests);
            contarActividad(this.data.competiciones);

            const currentMonth = new Date().getMonth();
            const labelsUltimosMeses = [];
            const dataUltimosMeses = [];

            for(let i = 5; i >= 0; i--) {
                const idx = (currentMonth - i + 12) % 12;
                labelsUltimosMeses.push(mesesNombres[idx]);
                dataUltimosMeses.push(conteoMeses[idx]);
            }

            const ctx = ctxDashDoughnut.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, 200);
            gradient.addColorStop(0, '#5da400');
            gradient.addColorStop(1, 'rgba(93, 164, 0, 0.15)');

            this.dashDoughnutInstance = new Chart(ctxDashDoughnut, {
                type: 'bar',
                data: {
                    labels: labelsUltimosMeses,
                    datasets: [{
                        label: 'Sesiones Totales',
                        data: dataUltimosMeses,
                        backgroundColor: gradient,
                        borderColor: '#5da400',
                        borderWidth: 2,
                        borderRadius: 8,
                        borderSkipped: false
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: chartTick, font: { size: 10, weight: 'bold' } } },
                        y: { grid: { color: chartGrid }, ticks: { color: chartTick, stepSize: 1 } }
                    }
                }
            });
        }

        // DASHBOARD 2: POLAR AREA
        const ctxDashRadar = document.getElementById('dashRadarChart');
        if (ctxDashRadar && this.isChartVisible(ctxDashRadar)) {
            const numGym = this.data.gym.length;
            const numEsp = this.data.especifico.length;
            const numTest = this.data.tests.length;
            const numComp = this.data.competiciones.length;

            const hasData = (numGym + numEsp + numTest + numComp) > 0;
            // RONDA 4.1 (P1-10): sin datos no se crea el chart.
            if (!hasData) {
                if (this.dashRadarInstance) { this.dashRadarInstance.destroy(); this.dashRadarInstance = null; }
                this.setChartEmpty(ctxDashRadar, true, 'Registra sesiones, tests o competiciones para ver la distribución de tu trabajo.');
                safeCreateIcons();
            } else {
                this.setChartEmpty(ctxDashRadar, false);
                if (this.dashRadarInstance) this.dashRadarInstance.destroy();
            }
            if (hasData) this.dashRadarInstance = new Chart(ctxDashRadar, {
                type: 'polarArea',
                data: {
                    labels: ['Fuerza / Gym', 'Trabajo Específico', 'Tests Mensuales', 'Competición'],
                    datasets: [{
                        // RONDA 4.1 (P0-5): paleta unica (verde, voltio,
                        // tinta, dorado solo 4a serie).
                        data: [numGym, numEsp, numTest, numComp],
                        backgroundColor: ['rgba(93, 164, 0, 0.6)','rgba(198, 242, 78, 0.6)','rgba(19, 26, 21, 0.5)','rgba(122, 92, 0, 0.6)'],
                        borderColor: ['#5da400','#c6f24e','#131a15','#7a5c00'],
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'bottom', labels: { color: chartTick, boxWidth: 10, font: { size: 10 } } }
                    },
                    scales: {
                        r: { grid: { color: chartGrid }, ticks: { display: false }, angleLines: { color: chartGrid } }
                    }
                }
            });
        }

        // GRÁFICO DE PROGRESIÓN DE GIMNASIO
        const ctxGymProg = document.getElementById('gymProgressionChart');
        if (ctxGymProg && this.isChartVisible(ctxGymProg)) {
            const gymSelect = document.getElementById('gym-chart-filter');
            let opcionesEjercicios = new Set();
            
            this.data.gym.forEach(s => s.ejercicios.forEach(e => opcionesEjercicios.add(e.ejercicio)));
            opcionesEjercicios = Array.from(opcionesEjercicios);

            if (gymSelect) {
                const currentVal = gymSelect.value;
                gymSelect.innerHTML = opcionesEjercicios.length ? opcionesEjercicios.map(o => `<option value="${o}">${o}</option>`).join('') : `<option value="">Sin registros</option>`;
                if (opcionesEjercicios.includes(currentVal)) gymSelect.value = currentVal;
                else if (opcionesEjercicios.length > 0) gymSelect.value = opcionesEjercicios[0];
            }

            const selectedGymEj = gymSelect?.value;
            const gymData = [];

            if (selectedGymEj) {
                this.data.gym.forEach(sesion => {
                    const ejData = sesion.ejercicios.find(e => e.ejercicio === selectedGymEj);
                    if (ejData) {
                        let maxKg = 0;
                        let bestRmEst = 0;
                        let desgloseStr = [];

                        ejData.series.forEach((serie, idx) => {
                            // RONDA 2: las series de tiempo no tienen kg/reps.
                            if (isTimeSeries(serie)) { desgloseStr.push(`Serie ${idx + 1}: ${fmtMMSS(serie.tiempoSeg)}`); return; }
                            const kg = parseFloat(serie.kg) || 0;
                            const reps = parseInt(serie.reps) || 0;
                            if (kg > maxKg) maxKg = kg;
                            const rmEst = kg * (1 + 0.0333 * reps);
                            if (rmEst > bestRmEst) bestRmEst = rmEst;
                            desgloseStr.push(`Serie ${idx + 1}: ${kg} kg × ${reps} reps`);
                        });

                        gymData.push({
                            fecha: sesion.fecha,
                            maxKg: maxKg,
                            rmEstimado: Math.round(bestRmEst),
                            desglose: desgloseStr
                        });
                    }
                });
            }

            gymData.sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

            if (this.gymProgressionChartInstance) this.gymProgressionChartInstance.destroy();
            // RONDA 4.1 (P1-10): sin datos no se crea el chart.
            if (!gymData.length) {
                this.gymProgressionChartInstance = null;
                this.setChartEmpty(ctxGymProg, true, 'Registra entrenos de gimnasio para ver tu progresión aquí.');
                safeCreateIcons();
            } else {
                this.setChartEmpty(ctxGymProg, false);
            }
            if (!gymData.length) { /* se salta la creacion del chart */ }
            else this.gymProgressionChartInstance = new Chart(ctxGymProg, {
                type: 'line',
                data: {
                    labels: gymData.map(d => d.fecha),
                    datasets: [
                        {
                            label: 'Peso Máximo Levantado (kg)',
                            data: gymData.map(d => d.maxKg),
                            // RONDA 4.1 (P0-5): verde unico, no esmeralda.
                            borderColor: '#5da400',
                            backgroundColor: 'rgba(93, 164, 0, 0.15)',
                            borderWidth: 3, pointBackgroundColor: '#0b0b0c', pointBorderColor: '#5da400',
                            pointBorderWidth: 2, pointRadius: 5, fill: true, tension: 0.3
                        },
                        {
                            label: '1RM Estimado del día',
                            data: gymData.map(d => d.rmEstimado),
                            borderColor: 'rgba(93, 164, 0, 0.7)',
                            borderDash: [5, 5],
                            borderWidth: 2, pointRadius: 0, fill: false, tension: 0.3
                        }
                    ]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { display: true, labels: { color: chartTick, boxWidth: 12 } },
                        tooltip: {
                            callbacks: {
                                afterBody: function(context) {
                                    if (gymData.length > 0) {
                                        const idx = context[0].dataIndex;
                                        return [' ', 'DETALLE DE SERIES:', ...gymData[idx].desglose];
                                    }
                                }
                            }
                        }
                    },
                    scales: {
                        x: { grid: { color: chartGrid, drawBorder: false } },
                        y: { grid: { color: chartGrid, drawBorder: false }, title: { display: true, text: 'Kilos', color: chartInk } }
                    }
                }
            });
        }

        // GRÁFICO DE TESTS 
        const ctxTest = document.getElementById('testChart');
        if (ctxTest && this.isChartVisible(ctxTest)) {
            const filterSelect = document.getElementById('test-chart-filter-name');
            if (filterSelect) {
                const nombresUnicos = [...new Set(this.data.tests.map(t => t.tipo === 'gimnasio' ? t.ejercicio : t.subtipo))];
                const valPrevio = filterSelect.value;
                filterSelect.innerHTML = nombresUnicos.length ? nombresUnicos.map(n => `<option value="${n}">${n}</option>`).join('') : `<option value="">Sin tests registrados</option>`;
                if (nombresUnicos.includes(valPrevio)) filterSelect.value = valPrevio;
            }

            const testSeleccionado = filterSelect?.value || '';
            
            const testFiltrados = this.data.tests
                .filter(t => (t.tipo === 'gimnasio' ? t.ejercicio : t.subtipo) === testSeleccionado)
                .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

            if (this.testChartInstance) this.testChartInstance.destroy();
            // RONDA 4.1 (P1-10): sin datos no se crea el chart.
            if (!testFiltrados.length) {
                this.testChartInstance = null;
                this.setChartEmpty(ctxTest, true, 'Registra un test para ver su evolución aquí.');
                safeCreateIcons();
            } else this.setChartEmpty(ctxTest, false);
            if (testFiltrados.length) this.testChartInstance = new Chart(ctxTest, {
                type: 'line',
                data: {
                    labels: testFiltrados.map(t => t.fecha),
                    datasets: [{
                        label: `Evolución (${testSeleccionado || 'Test'})`,
                        data: testFiltrados.map(t => t.resultado),
                        borderColor: '#5da400', backgroundColor: 'rgba(93, 164, 0, 0.12)',
                        borderWidth: 3, pointBackgroundColor: '#ffffff', pointBorderColor: '#5da400',
                        pointBorderWidth: 2, pointRadius: 5, fill: true, tension: 0.3
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: true, labels: { color: chartTick, boxWidth: 12 } } },
                    scales: { x: { grid: { color: chartGrid, drawBorder: false } }, y: { grid: { color: chartGrid, drawBorder: false } } }
                }
            });
        }

        // GRÁFICO DE COMPETICIONES
        const ctxComp = document.getElementById('compChart');
        if (ctxComp && this.isChartVisible(ctxComp)) {
            const compSelect = document.getElementById('comp-chart-filter-disc');
            if (compSelect) {
                const distinctDiscs = [...new Set(this.data.competiciones.map(c => c.disciplina))];
                const currentVal = compSelect.value;
                compSelect.innerHTML = distinctDiscs.length ? distinctDiscs.map(d => `<option value="${d}">${d}</option>`).join('') : `<option value="100m">100m</option>`;
                if (distinctDiscs.includes(currentVal)) compSelect.value = currentVal;
            }

            const selectedCompDisc = compSelect?.value || '100m';
            
            const comps = this.data.competiciones
                .filter(c => c.disciplina === selectedCompDisc)
                .sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

            if (this.compChartInstance) this.compChartInstance.destroy();
            // RONDA 4.1 (P1-10): sin datos no se crea el chart.
            if (!comps.length) {
                this.compChartInstance = null;
                this.setChartEmpty(ctxComp, true, 'Registra competiciones para ver la evolución de tus marcas.');
                safeCreateIcons();
            } else this.setChartEmpty(ctxComp, false);
            if (comps.length) this.compChartInstance = new Chart(ctxComp, {
                type: 'line',
                data: {
                    labels: comps.map(c => c.fecha),
                    datasets: [{
                        label: `Evolución Marca (${selectedCompDisc})`,
                        data: comps.map(c => parseFloat(c.resultado) || 0),
                        // RONDA 4.1 (P0-5): verde unico, no azul.
                        borderColor: '#5da400', backgroundColor: 'rgba(93, 164, 0, 0.12)',
                        borderWidth: 3, pointBackgroundColor: '#0b0b0c', pointBorderColor: '#5da400',
                        pointBorderWidth: 2, pointRadius: 5, fill: true, tension: 0.3
                    }]
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: { legend: { display: true, labels: { color: chartTick, boxWidth: 12 } } },
                    scales: { x: { grid: { color: chartGrid, drawBorder: false } }, y: { grid: { color: chartGrid, drawBorder: false } } }
                }
            });
        }
    }
}

const app = new AthleticsApp();
const arcade = new ArcadeEngine(app);

window.app = app;
window.arcade = arcade;
