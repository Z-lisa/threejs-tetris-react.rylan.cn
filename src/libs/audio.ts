// 音效管理器
export class AudioManager {
    private static instance: AudioManager;
    private audioContext: AudioContext | null = null;
    private sounds: Map<string, AudioBuffer | null> = new Map();
    private enabled: boolean = true;
    private volume: number = 0.5;

    private constructor() {
        // 懒加载 AudioContext，需要用户交互后才能创建
    }

    static getInstance(): AudioManager {
        if (!AudioManager.instance) {
            AudioManager.instance = new AudioManager();
        }
        return AudioManager.instance;
    }

    // 初始化音频上下文
    init(): void {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }

    // 使用 Web Audio API 生成音效
    private createTone(frequency: number, duration: number, _type: OscillatorType = 'sine'): AudioBuffer {
        if (!this.audioContext) {
            this.init();
        }
        const ctx = this.audioContext!;
        const sampleRate = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, duration * sampleRate, sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < buffer.length; i++) {
            const t = i / sampleRate;
            // 添加包络使声音更自然
            const envelope = Math.exp(-3 * t / duration);
            data[i] = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.3;
        }

        return buffer;
    }

    // 播放音效
    playSound(name: string): void {
        if (!this.enabled || !this.audioContext) return;

        let buffer = this.sounds.get(name);
        if (!buffer) {
            // 生成默认音效
            buffer = this.generateDefaultSound(name);
            if (buffer) {
                this.sounds.set(name, buffer);
            }
        }

        if (buffer) {
            const source = this.audioContext.createBufferSource();
            const gainNode = this.audioContext.createGain();
            
            source.buffer = buffer;
            gainNode.gain.value = this.volume;
            
            source.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            source.start();
        }
    }

    // 生成默认音效
    private generateDefaultSound(name: string): AudioBuffer | null {
        switch (name) {
            case 'move':
                return this.createTone(200, 0.05, 'sine');
            case 'rotate':
                return this.createTone(400, 0.1, 'triangle');
            case 'drop':
                return this.createTone(150, 0.15, 'sawtooth');
            case 'clear':
                // 清除行的音效 - 上升音阶
                return this.createArpeggio([523.25, 659.25, 783.99, 1046.50], 0.3);
            case 'combo':
                // 连击音效 - 更华丽的音阶
                return this.createArpeggio([523.25, 659.25, 783.99, 1046.50, 1318.51], 0.4);
            case 'gameover':
                // 游戏结束 - 下降音阶
                return this.createArpeggio([440, 349.23, 293.66, 246.94], 0.5);
            case 'levelup':
                // 升级音效
                return this.createArpeggio([440, 554.37, 659.25, 880], 0.4);
            default:
                return null;
        }
    }

    // 创建琶音音效
    private createArpeggio(frequencies: number[], duration: number): AudioBuffer {
        if (!this.audioContext) {
            this.init();
        }
        const ctx = this.audioContext!;
        const sampleRate = ctx.sampleRate;
        const totalSamples = Math.floor(duration * sampleRate);
        const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
        const data = buffer.getChannelData(0);

        const noteDuration = duration / frequencies.length;
        const samplesPerNote = Math.floor(noteDuration * sampleRate);

        frequencies.forEach((freq, index) => {
            const startSample = index * samplesPerNote;
            const endSample = Math.min((index + 1) * samplesPerNote, totalSamples);

            for (let i = startSample; i < endSample; i++) {
                const t = (i - startSample) / sampleRate;
                const envelope = Math.exp(-5 * t / noteDuration);
                data[i] += Math.sin(2 * Math.PI * freq * t) * envelope * 0.3;
            }
        });

        return buffer;
    }

    // 设置音量
    setVolume(vol: number): void {
        this.volume = Math.max(0, Math.min(1, vol));
    }

    // 获取音量
    getVolume(): number {
        return this.volume;
    }

    // 启用/禁用音效
    setEnabled(enabled: boolean): void {
        this.enabled = enabled;
    }

    // 是否启用
    isEnabled(): boolean {
        return this.enabled;
    }
}

// 导出单例实例
export const audioManager = AudioManager.getInstance();
