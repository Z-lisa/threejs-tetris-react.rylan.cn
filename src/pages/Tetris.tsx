import { useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Html, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';

import { CameraDirectionUpdater, ControlButton, MiniAxes, MobileControlGroup, ThreeSidedGrid } from '@/components';
import { Block, TetriminoGroup, TetriminoPile, TETRIMINOS, type TetriminoType } from '@/components/Tetrimino';

import { HIGH_SCORE_KEY, type ThreePosition } from '@/libs/common';
import { applyRandomRotation, getRandomPosition, getRandomTetrimino } from '@/libs/generator';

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
        setGameStarted(true);
        const newType = getRandomTetrimino();
        const newBlocks = applyRandomRotation(TETRIMINOS[newType].blocks);
        const newPosition = getRandomPosition(newBlocks);
        setCurrType(newType);
        setBlocks(newBlocks);
        setPosition(newPosition);
        setNextType(getRandomTetrimino());
        setIsPaused(false);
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
        if (fallIntervalRef.current) {
            clearInterval(fallIntervalRef.current);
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
        }, 1000) as unknown as number;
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
        const azimuthAngle = controlsRef.current?.getAzimuthalAngle() || 0;
        switch (e.key.toUpperCase()) {
            case 'W':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    z -= 1;
                } else {
                    x -= 1;
                }
                break;
            case 'S':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    z += 1;
                } else {
                    x += 1;
                }
                break;
            case 'A':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    x -= 1;
                } else {
                    z += 1;
                }
                break;
            case 'D':
                if (azimuthAngle >= 0 && azimuthAngle < Math.PI / 4) {
                    x += 1;
                } else {
                    z -= 1;
                }
                break;
            case 'Q':
                newBlocks = blocks.map(block => ({ x: block.x, y: block.z, z: -block.y }));
                break;
            case 'E':
                newBlocks = blocks.map(block => ({ x: -block.z, y: block.y, z: block.x }));
                break;
            case 'R':
                newBlocks = blocks.map(block => ({ x: block.y, y: -block.x, z: block.z }));
                break;
            case ' ':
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
        setScore(prevScore => prevScore + 10);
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
                            <TetriminoGroup position={position} type={currType} blocks={blocks} />
                        )}
                        <TetriminoPile grid={gridState} />
                    </Canvas>
                </div>

                {/* 其余信息 */}
                <div className="game-canvas-right">
                    <Canvas style={{ width: '100%', height: '100%' }}>
                        <ambientLight />

                        {gameStarted &&
                            <Html position={[-0.75, 1.6, 0]} className="score-label">
                                <div className="score-item">
                                    <h2>Score</h2>
                                    <h2>{score}</h2>
                                </div>
                                {highScore > 0 && (
                                    <div className="score-item">
                                        <h2>High</h2>
                                        <h2>{highScore}</h2>
                                    </div>
                                )}
                            </Html>
                        }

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

                        <Html position={[-0.85, 0.2, 0]} className='instructions-label'>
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

                        <MiniAxes position={[1.5, -2.5, 0]} direction={cameraDirection}/>
                    </Canvas>
                </div>

                <MobileControlGroup />
            </div>
        </>
    );
}

export default Tetris;
