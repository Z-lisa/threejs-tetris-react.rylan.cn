import { useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Html, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';

import { CameraDirectionUpdater, ControlButton, MobileControlGroup, ThreeSidedGrid } from '@/components';
import { Block, TetriminoGroup, TetriminoPile, GhostTetrimino, TETRIMINOS, type TetriminoType } from '@/components/Tetrimino';

import { HIGH_SCORE_KEY, type ThreePosition, calculateLevel, calculateFallSpeed, LEVEL_CONFIG } from '@/libs/common';
import { applyRandomRotation, getRandomPosition, getRandomTetrimino } from '@/libs/generator';
import { audioManager } from '@/libs/audio';

const Tetris: React.FC = () => {
    const [currType, setCurrType] = useState<TetriminoType | null>(null);
    const [nextType, setNextType] = useState<TetriminoType | null>(null);
    const [position, setPosition] = useState<ThreePosition | null>(null);
    const [blocks, setBlocks] = useState<Block[] | null>(null);
    const [score, setScore] = useState(0);
    const [highScore, setHighScore] = useState(() => {
        const savedScore = localStorage.getItem(HIGH_SCORE_KEY);
        return savedScore ? parseInt(savedScore) : 0;
    });

    const [isPaused, setIsPaused] = useState(false);
    const [gameStarted, setGameStarted] = useState(false);
    const [gameOver, setGameOver] = useState(false);

    // 游戏统计
    const [level, setLevel] = useState(1);
    const [linesCleared, setLinesCleared] = useState(0);
    const [gameTime, setGameTime] = useState(0);
    const [combo, setCombo] = useState(0);
    const [lastClearTime, setLastClearTime] = useState(0);

    const [cameraDirection, setCameraDirection] = useState(new Vector3());
    const [gridState, setGridState] = useState<(string | null)[][][]>(() => {
        const initialState = [];
        for (let i = 0; i < 6; i++) {
            const xLayer = [];
            for (let j = 0; j < 6; j++) {
                const yLayer = new Array(12).fill(null);
                xLayer.push(yLayer);
            }
            initialState.push(xLayer);
        }
        return initialState;
    });

    const controlsRef = useRef<OrbitControlsImpl | null>(null);
    const fallIntervalRef = useRef<number | undefined>();
    const gameTimeRef = useRef<number | undefined>();

    // 初始化新方块
    const generateNewTetrimino = () => {
        if (gameOver || !nextType) return;

        setCurrType(nextType);
        const newBlocks = applyRandomRotation(TETRIMINOS[nextType].blocks);
        const newPosition = getRandomPosition(newBlocks);
        setBlocks(newBlocks);
        setPosition(newPosition);
        startFall();
        const newNextType = getRandomTetrimino();
        setNextType(newNextType);
    };

    // 开始游戏
    const startGame = () => {
        // 初始化音频（需要用户交互）
        audioManager.init();
        
        setGameStarted(true);
        const newType = getRandomTetrimino();
        const newBlocks = applyRandomRotation(TETRIMINOS[newType].blocks);
        const newPosition = getRandomPosition(newBlocks);
        setCurrType(newType);
        setBlocks(newBlocks);
        setPosition(newPosition);
        setNextType(getRandomTetrimino());
        setIsPaused(false);
        
        // 初始化统计
        setLevel(1);
        setLinesCleared(0);
        setGameTime(0);
        setCombo(0);
        setLastClearTime(0);
        
        // 启动游戏时间计时器
        if (gameTimeRef.current) {
            clearInterval(gameTimeRef.current);
        }
        gameTimeRef.current = setInterval(() => {
            setGameTime(prev => prev + 1);
        }, 1000) as unknown as number;
    };

    // 结束游戏
    const resetGame = () => {
        setCurrType(null);
        setBlocks(null);
        setPosition(null);
        setNextType(null);
        setScore(0);
        setGridState(prevState => {
            const newState = [...prevState];
            for (let i = 0; i < 6; i++) {
                for (let j = 0; j < 6; j++) {
                    newState[i][j].fill(null);
                }
            }
            return newState;
        });
        setIsPaused(false);
        setGameStarted(false);
        setGameOver(false);
        
        // 重置统计
        setLevel(1);
        setLinesCleared(0);
        setGameTime(0);
        setCombo(0);
        setLastClearTime(0);
        
        if (fallIntervalRef.current) {
            clearInterval(fallIntervalRef.current);
        }
        if (gameTimeRef.current) {
            clearInterval(gameTimeRef.current);
        }
    };

    const handleGameEnd = () => {
        if (score > highScore) {
            setHighScore(score);
            localStorage.setItem(HIGH_SCORE_KEY, score.toString());
        }
        resetGame();
    };

    // 暂停游戏
    const togglePause = () => {
        setIsPaused(prevIsPaused => !prevIsPaused);
    };

    // 方块开始下落
    const startFall = () => {
        if (!position || !blocks || !currType || isPaused || gameOver) return;
        if (fallIntervalRef.current) {
            clearInterval(fallIntervalRef.current);
        }
        const currentLevel = calculateLevel(score);
        const fallSpeed = calculateFallSpeed(currentLevel);
        fallIntervalRef.current = setInterval(() => {
            const [x, y, z] = position;
            const newY = y - 1;
            const predictedBlocksPosition = blocks.map(block => ({ x: block.x + x, y: block.y + newY, z: block.z + z }));
            if (isValidPosition(predictedBlocksPosition)) {
                setPosition([x, newY, z]);
            } else {
                addBlockToGrid(blocks.map(block => ({ x: block.x + x, y: block.y + y, z: block.z + z })), TETRIMINOS[currType].color);
                generateNewTetrimino();
            }
        }, fallSpeed) as unknown as number;
    };

    // 限制方块运动边界
    const isValidPosition = (newBlocks: Block[]) => {
        for (let { x, y, z } of newBlocks) {
            x = Math.floor(x);
            y = Math.floor(y);
            z = Math.floor(z);
            if (
                x < 0 || x >= 6 ||
                z < 0 || z >= 6 ||
                y < 0 || y >= 12 ||
                gridState[x][z][y] !== null
            ) {
                return false;
            }
        }
        return true;
    };

    // 添加当前方块到已下落的方块集合
    const addBlockToGrid = (blocksPosition: Block[], color: string) => {
        const newGridState = [...gridState];
        for (const block of blocksPosition) {
            const x = Math.floor(block.x);
            const y = Math.floor(block.y);
            const z = Math.floor(block.z);
            newGridState[x][z][y] = color;
        }
        setGridState(newGridState);
        setScore(prevScore => prevScore + 2);
        for (let y = 0; y < 12; y++) {
            if (isRowFull(y)) {
                clearRow(y);
            }
        }
        for (let x = 0; x < 6; x++) {
            for (let z = 0; z < 6; z++) {
                if (newGridState[x][z][11] !== null) {
                    setGameOver(true);
                    audioManager.playSound('gameover');
                    if (gameTimeRef.current) {
                        clearInterval(gameTimeRef.current);
                    }
                    break;
                }
            }
        }
    };

    // 操控位置移动
    const handleKeyDown = (e: KeyboardEvent) => {
        if (isPaused || !position || !blocks) return;
        let [x, y, z] = position;
        let newBlocks = blocks;
        let moved = false;
        let rotated = false;
        const azimuthAngle = controlsRef.current?.getAzimuthalAngle() || 0;
        switch (e.key.toUpperCase()) {
            case 'W':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    z -= 1;
                } else {
                    x -= 1;
                }
                moved = true;
                break;
            case 'S':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    z += 1;
                } else {
                    x += 1;
                }
                moved = true;
                break;
            case 'A':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    x -= 1;
                } else {
                    z += 1;
                }
                moved = true;
                break;
            case 'D':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    x += 1;
                } else {
                    z -= 1;
                }
                moved = true;
                break;
            case 'Q':
                newBlocks = blocks.map(block => ({ x: block.x, y: block.z, z: -block.y }));
                rotated = true;
                break;
            case 'E':
                newBlocks = blocks.map(block => ({ x: -block.z, y: block.y, z: block.x }));
                rotated = true;
                break;
            case 'R':
                newBlocks = blocks.map(block => ({ x: block.y, y: -block.x, z: block.z }));
                rotated = true;
                break;
            case ' ':
                audioManager.playSound('drop');
                hardDrop();
                return;
            default:
                break;
        }
        
        const newBlocksPosition = newBlocks.map(block => ({ x: block.x + x, y: block.y + y, z: block.z + z }));
        if (isValidPosition(newBlocksPosition)) {
            setPosition([x, y, z]);
            setBlocks(newBlocks);
            startFall();
            
            // 播放音效
            if (moved) {
                audioManager.playSound('move');
            } else if (rotated) {
                audioManager.playSound('rotate');
            }
        }
    };

    // 硬降落
    const hardDrop = () => {
        if (gameOver || !position || !blocks || !currType) return;
        let [x, y, z] = position;
        while (true) {
            const newY = y - 1;
            const predictedBlocksPosition = blocks.map(block => ({ x: block.x + x, y: block.y + newY, z: block.z + z }));
            if (!isValidPosition(predictedBlocksPosition)) {
                break;
            }
            y = newY;
        }
        addBlockToGrid(blocks.map(block => ({ x: block.x + x, y: block.y + y, z: block.z + z })), TETRIMINOS[currType].color);
        generateNewTetrimino();
    };

    // 检查某一行是否已满
    const isRowFull = (y: number): boolean => {
        for (let x = 0; x < 6; x++) {
            for (let z = 0; z < 6; z++) {
                if (gridState[x][z][y] === null) {
                    return false;
                }
            }
        }
        return true;
    };

    // 清空已满的一行
    const clearRow = (y: number) => {
        const newGridState = [...gridState];
        for (let i = y; i < 11; i++) {
            for (let x = 0; x < 6; x++) {
                for (let z = 0; z < 6; z++) {
                    newGridState[x][z][i] = newGridState[x][z][i + 1];
                }
            }
        }
        for (let x = 0; x < 6; x++) {
            for (let z = 0; z < 6; z++) {
                newGridState[x][z][11] = null;
            }
        }
        setGridState(newGridState);
        
        // 更新行数统计
        setLinesCleared(prev => prev + 1);
        
        // 计算连击
        const now = Date.now();
        let newCombo = 1;
        if (now - lastClearTime < 5000) { // 5秒内消除算连击
            newCombo = combo + 1;
        }
        setCombo(newCombo);
        setLastClearTime(now);
        
        // 基础分数 + 连击奖励
        const baseScore = 10;
        const comboBonus = newCombo > 1 ? (newCombo - 1) * 5 : 0;
        setScore(prevScore => prevScore + baseScore + comboBonus);
        
        // 检查等级提升
        const newLevel = calculateLevel(score + baseScore + comboBonus);
        if (newLevel > level) {
            setLevel(newLevel);
            audioManager.playSound('levelup');
        }
        
        // 播放音效
        if (newCombo > 1) {
            audioManager.playSound('combo');
        } else {
            audioManager.playSound('clear');
        }
    };

    useEffect(() => {
        const cleanupFall = () => {
            if (fallIntervalRef.current) {
                clearInterval(fallIntervalRef.current);
            }
        };
        if (gameStarted && !isPaused) {
            startFall();
            window.addEventListener('keydown', handleKeyDown);
        } else {
            cleanupFall();
            window.removeEventListener('keydown', handleKeyDown);
        }
        return () => {
            cleanupFall();
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [position, blocks, gameStarted, isPaused]);

    useEffect(() => {
        if (gameOver && score > highScore) {
            setHighScore(score);
            localStorage.setItem(HIGH_SCORE_KEY, score.toString());
        }
    }, [gameOver, score, highScore]);

    return (
        <>
            {/* 页面标题 */}
            <div className="game-header">
                <h1 className="title-3d">3D Tetris</h1>

                <div className="game-buttons-container">
                    <ControlButton
                        bgColor="#77c899"
                        shadowColor="#27ae60"
                        onClick={gameStarted ? handleGameEnd : startGame}
                    >
                        {gameStarted ? "Quit" : "Start Game"}
                    </ControlButton>

                    <ControlButton
                        style={{ display: gameStarted && !gameOver ? 'block' : 'none' }}
                        bgColor="#d77469"
                        shadowColor="#c0392b"
                        onClick={togglePause}
                    >
                        {isPaused ? "Continue" : "Pause"}
                    </ControlButton>
                </div>
            </div>

            {/* 游戏主体 */}
            <div className="game-container">
                {gameOver && (
                    <div className="game-over-container">
                        <h1>Game Over</h1>
                        <div className="game-stats-summary">
                            <p>Final Score: <strong>{score}</strong></p>
                            <p>Level Reached: <strong>{level}</strong></p>
                            <p>Lines Cleared: <strong>{linesCleared}</strong></p>
                            <p>Time: <strong>{Math.floor(gameTime / 60)}:{(gameTime % 60).toString().padStart(2, '0')}</strong></p>
                        </div>
                        <button className="restart-button" onClick={resetGame}>
                            Play Again
                        </button>
                    </div>
                )}
                
                {isPaused && gameStarted && !gameOver && (
                    <div className="pause-menu-container">
                        <h1>Paused</h1>
                        <div className="pause-stats">
                            <p>Score: {score}</p>
                            <p>Level: {level}</p>
                            <p>Lines: {linesCleared}</p>
                        </div>
                        <button className="resume-button" onClick={togglePause}>
                            Resume
                        </button>
                        <button className="quit-button" onClick={handleGameEnd}>
                            Quit Game
                        </button>
                    </div>
                )}

                {/* 游戏内容 */}
                <div className="game-canvas-left">
                    <Canvas>
                        <ambientLight intensity={2} />
                        <OrbitControls
                            ref={controlsRef}
                            target={[2, 6, 0]}
                            minDistance={20} maxDistance={20}
                            minPolarAngle={0} maxPolarAngle={Math.PI / 2}
                            minAzimuthAngle={0} maxAzimuthAngle={Math.PI / 2}
                            enabled={!isPaused}
                            enablePan={false}
                        />
                        <CameraDirectionUpdater onChange={setCameraDirection} />

                        <ThreeSidedGrid />
                        {currType && position && blocks && (
                            <>
                                <GhostTetrimino position={position} blocks={blocks} grid={gridState} />
                                <TetriminoGroup position={position} type={currType} blocks={blocks} />
                            </>
                        )}
                        <TetriminoPile grid={gridState} />
                    </Canvas>
                </div>

                {/* 其余信息 */}
                <div className="game-canvas-right">
                    <Canvas style={{ width: '100%', height: '100%' }}>
                        <ambientLight />

                        {gameStarted &&
                            <Html position={[-0.75, 1.8, 0]} className="score-label">
                                <div className="score-item">
                                    <h2>Score</h2>
                                    <h2>{score}</h2>
                                </div>
                                <div className="score-item">
                                    <h2>Level</h2>
                                    <h2>{level}</h2>
                                </div>
                                {highScore > 0 && (
                                    <div className="score-item">
                                        <h2>High</h2>
                                        <h2>{highScore}</h2>
                                    </div>
                                )}
                            </Html>
                        }

                        {gameStarted && (
                            <Html position={[-0.75, 1.3, 0]} className="stats-label">
                                <div className="stats-item">
                                    <span>Lines: {linesCleared}</span>
                                    <span>Time: {Math.floor(gameTime / 60)}:{(gameTime % 60).toString().padStart(2, '0')}</span>
                                </div>
                                {combo > 1 && (
                                    <div className="combo-display">
                                        🔥 Combo x{combo}!
                                    </div>
                                )}
                            </Html>
                        )}

                        {nextType && (
                            <>
                                <Html position={[-0.75, 0.55, 0]}>
                                    <h2>Next</h2>
                                </Html>
                                <TetriminoGroup
                                    position={[0.5, 0.4, 0]}
                                    type={nextType}
                                    blocks={TETRIMINOS[nextType].blocks}
                                    scale={0.15}
                                />
                            </>
                        )}

                        <Html position={[-0.85, -0.5, 0]} className='instructions-label'>
                            <div>
                                <h3>How to Play</h3>
                                <ul>
                                    <li><strong>Move:</strong> <span>W</span> <span>A</span> <span>S</span> <span>D</span></li>
                                    <li><strong>Rotate X:</strong> <span>Q</span></li>
                                    <li><strong>Rotate Y:</strong> <span>E</span></li>
                                    <li><strong>Rotate Z:</strong> <span>R</span></li>
                                    <li><strong>Hard Drop:</strong> <span>Space</span></li>
                                    <li><strong>Camera:</strong> <span>Drag Mouse</span></li>
                                </ul>
                                <div className="game-tip">
                                    <span className="tip-icon">💡</span>
                                    <span className="tip-text">Fill a complete layer to clear it and earn <strong>+10 points</strong>!</span>
                                </div>
                            </div>
                        </Html>

                        {/* <MiniAxes position={[1.5, -2.5, 0]} direction={cameraDirection}/> */}
                    </Canvas>
                </div>

                <MobileControlGroup />
            </div>
        </>
    );
}

export default Tetris;
