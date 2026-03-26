export type ThreePosition = [number, number, number];

export const HIGH_SCORE_KEY = "tetris_high_score";

// 游戏等级配置
export const LEVEL_CONFIG = {
    baseSpeed: 1000, // 基础下落速度（毫秒）
    speedDecrement: 80, // 每级减少的速度
    minSpeed: 200, // 最快速度
    levelUpScore: 100, // 每100分升一级
};

// 计算当前等级
export const calculateLevel = (score: number): number => {
    return Math.floor(score / LEVEL_CONFIG.levelUpScore) + 1;
};

// 计算下落速度
export const calculateFallSpeed = (level: number): number => {
    const speed = LEVEL_CONFIG.baseSpeed - (level - 1) * LEVEL_CONFIG.speedDecrement;
    return Math.max(speed, LEVEL_CONFIG.minSpeed);
};