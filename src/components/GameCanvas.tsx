'use client';

import React, { useRef, useEffect, useState } from 'react';
import GoalPost from './GoalPost';
import { playThrowSound, playSuccessSound } from '../utils/sound';

interface Point {
    x: number;
    y: number;
}

interface Ball {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
}

interface Goal {
    id: number;
    color: string;
    x: number;
    y: number;
    width: number;
    height: number;
    isCorrect: boolean;
    text: string; // Answer text
}

const GameCanvas: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [ball, setBall] = useState<Ball>({ x: 0, y: 0, vx: 0, vy: 0, radius: 50 });
    const [goals, setGoals] = useState<Goal[]>([]);
    const [score, setScore] = useState(0);
    const [message, setMessage] = useState('Loading...');
    // Removed isDrawing state as we use refs for drag logic to avoid re-renders during drag
    const [currentLevel, setCurrentLevel] = useState(1);
    const [questionText, setQuestionText] = useState('');
    const [concept, setConcept] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const [notification, setNotification] = useState('');
    const [isGameOver, setIsGameOver] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);
    const [showInfo, setShowInfo] = useState(false);
    const [fadeCredits, setFadeCredits] = useState(false);

    // Game state refs for animation loop
    const ballRef = useRef<Ball>({ x: 0, y: 0, vx: 0, vy: 0, radius: 50 });
    const goalsRef = useRef<Goal[]>([]);
    const levelRef = useRef(1); // Ref to track level inside game loop
    const lastPosRef = useRef<Point | null>(null);
    const isDraggingRef = useRef(false);
    const isTransitioningRef = useRef(false);
    const dragVelocityRef = useRef<Point>({ x: 0, y: 0 });
    const questionsRef = useRef<any[]>([]); // Store parsed questions

    useEffect(() => {
        if (showInfo) {
            setFadeCredits(false);
            const timer = setTimeout(() => {
                setFadeCredits(true);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [showInfo]);

    useEffect(() => {
        // Load questions
        import('../utils/csvParser').then(async ({ parseQuestions }) => {
            try {
                // Fetch questions from Google Sheets CSV
                const sorular = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR2Q8DxQjcYvBGaZSmmWxplygtS4d1BKfG-8H3UyFbEXX8oG0jMXt9aw-8iJu2J5ZYJTGaZ6ae_UhvR/pub?gid=1384215809&single=true&output=csv';
                const sorularmini = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRvMYxaXI3rHz4QTqE5s9zPNyKaCeI2KUm5wXfwn0n_6oEzIh8UXDusGNfqHIKyQxqoGJGOAloe16kn/pub?gid=1384215809&single=true&output=csv';
                const response = await fetch(sorular);
                const text = await response.text();
                questionsRef.current = parseQuestions(text);
                initGame(1);
            } catch (e) {
                console.error("Failed to load questions", e);
                setMessage("Error loading questions from Google Sheets.");
            }
        });

        // Helper to calculate dimensions
        const getDimensions = () => {
            const width = window.innerWidth;
            const height = window.innerHeight;
            const minDim = Math.min(width, height);
            return {
                width,
                height,
                ballRadius: minDim * 0.04,
                goalSize: minDim * 0.18,
                padding: minDim * 0.05
            };
        };

        // Initialize game
        const initGame = (levelId: number) => {
            const { width, height, ballRadius, goalSize, padding } = getDimensions();

            // Center ball
            ballRef.current = {
                x: width / 2,
                y: height / 2,
                vx: 0,
                vy: 0,
                radius: ballRadius
            };
            setBall(ballRef.current);

            // Get current question
            const question = questionsRef.current.find(q => q.id === levelId);
            if (!question) {
                // This case handles if we try to init a level that doesn't exist, 
                // but the main game over logic is in the update loop now.
                return;
            }

            setQuestionText(question.question);
            setConcept(question.concept);
            setDifficulty(question.difficulty);
            setNotification(''); // Clear notification on new level

            // Prepare answers
            const answers = [
                { text: question.correctAnswer, isCorrect: true },
                { text: question.wrongAnswers[0], isCorrect: false },
                { text: question.wrongAnswers[1], isCorrect: false },
                { text: question.wrongAnswers[2], isCorrect: false },
            ];

            // Shuffle answers
            for (let i = answers.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [answers[i], answers[j]] = [answers[j], answers[i]];
            }

            // Setup goals (4 corners)
            const newGoals: Goal[] = [
                { id: 1, color: '#7c0055ff', x: padding, y: padding, width: goalSize, height: goalSize, isCorrect: answers[0].isCorrect, text: answers[0].text }, // Red
                { id: 2, color: '#e2153eff', x: width - goalSize - padding, y: padding, width: goalSize, height: goalSize, isCorrect: answers[1].isCorrect, text: answers[1].text }, // Blue
                { id: 3, color: '#22c55e', x: padding, y: height - goalSize - padding, width: goalSize, height: goalSize, isCorrect: answers[2].isCorrect, text: answers[2].text }, // Green
                { id: 4, color: '#eab308', x: width - goalSize - padding, y: height - goalSize - padding, width: goalSize, height: goalSize, isCorrect: answers[3].isCorrect, text: answers[3].text }, // Yellow
            ];

            goalsRef.current = newGoals;
            setGoals(newGoals);
        };

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationFrameId: number;

        const update = () => {
            const b = ballRef.current;

            // Apply friction (negligible as requested)
            // b.vx *= 0.99999; // Effectively no friction
            // b.vy *= 0.99999;

            // Only update physics if NOT dragging
            if (!isDraggingRef.current) {
                // Update position
                b.x += b.vx;
                b.y += b.vy;

                // Wall collisions (bounce)
                if (b.x - b.radius < 0) { b.x = b.radius; b.vx *= -0.8; }
                if (b.x + b.radius > canvas.width) { b.x = canvas.width - b.radius; b.vx *= -0.8; }
                if (b.y - b.radius < 0) { b.y = b.radius; b.vy *= -0.8; }
                if (b.y + b.radius > canvas.height) { b.y = canvas.height - b.radius; b.vy *= -0.8; }
            }

            // Goal collisions
            goalsRef.current.forEach(g => {
                if (
                    b.x > g.x && b.x < g.x + g.width &&
                    b.y > g.y && b.y < g.y + g.height
                ) {
                    if (g.isCorrect) {
                        if (isTransitioningRef.current) return; // Prevent double trigger

                        isTransitioningRef.current = true;
                        setScore(s => s + 1);
                        playSuccessSound();
                        setShowSuccess(true);

                        // Stop ball
                        b.vx = 0;
                        b.vy = 0;

                        setTimeout(() => {
                            // Reset ball to center
                            b.x = canvas.width / 2;
                            b.y = canvas.height / 2;
                            b.vx = 0;
                            b.vy = 0;

                            // Next Level
                            const nextLevel = levelRef.current + 1;
                            levelRef.current = nextLevel;
                            setCurrentLevel(nextLevel);

                            const question = questionsRef.current.find(q => q.id === nextLevel);

                            if (question) {
                                setQuestionText(question.question);
                                setConcept(question.concept);
                                setDifficulty(question.difficulty);
                                setNotification(''); // Clear notification
                                setMessage(`Level ${nextLevel}`);

                                const answers = [
                                    { text: question.correctAnswer, isCorrect: true },
                                    { text: question.wrongAnswers[0], isCorrect: false },
                                    { text: question.wrongAnswers[1], isCorrect: false },
                                    { text: question.wrongAnswers[2], isCorrect: false },
                                ];
                                // Shuffle
                                for (let i = answers.length - 1; i > 0; i--) {
                                    const j = Math.floor(Math.random() * (i + 1));
                                    [answers[i], answers[j]] = [answers[j], answers[i]];
                                }

                                const newGoals = [...goalsRef.current];
                                newGoals.forEach((ng, idx) => {
                                    ng.isCorrect = answers[idx].isCorrect;
                                    ng.text = answers[idx].text;
                                });
                                goalsRef.current = newGoals;
                                setGoals(newGoals);
                            } else {
                                // Game Over / Mastered
                                setIsGameOver(true);
                                setNotification("CONGRATULATIONS!");
                                setQuestionText("You have mastered the topic!");
                                setConcept("Topic Mastered");
                                setDifficulty("Done");
                                setGoals([]); // Remove goals
                                goalsRef.current = [];
                                cancelAnimationFrame(animationFrameId);
                                // return; // Stop update loop - actually we might want to keep drawing ball? No need.
                            }

                            setShowSuccess(false);
                            isTransitioningRef.current = false;
                        }, 2500); // 2.5s delay for slow motion animation

                    } else {
                        // Bounce off incorrect goal
                        const dx = b.x - (g.x + g.width / 2);
                        const dy = b.y - (g.y + g.height / 2);
                        if (Math.abs(dx) > Math.abs(dy)) {
                            b.vx *= -1;
                        } else {
                            b.vy *= -1;
                        }
                    }
                }
            });

            // Draw
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            // Draw Drag Line (optional visual cue)
            if (isDraggingRef.current && lastPosRef.current) {
                // Maybe draw a line or something? For now, just the ball moving is enough.
            }

            // Draw Ball
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
            ctx.fillStyle = 'white';
            ctx.fill();
            ctx.strokeStyle = 'black';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Draw soccer ball pattern (simplified)
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius * 0.6, 0, Math.PI * 2);
            ctx.stroke();

            animationFrameId = requestAnimationFrame(update);
        };

        update();

        const handleResize = () => {
            const { width, height, ballRadius, goalSize, padding } = getDimensions();

            canvas.width = width;
            canvas.height = height;

            // Update ball radius
            ballRef.current.radius = ballRadius;
            // Keep ball within bounds if screen shrank
            if (ballRef.current.x > width) ballRef.current.x = width - ballRadius;
            if (ballRef.current.y > height) ballRef.current.y = height - ballRadius;

            // Update goals positions and sizes
            const updatedGoals = goalsRef.current.map(g => {
                let newX = g.x;
                let newY = g.y;

                // Determine which corner based on ID (1=TL, 2=TR, 3=BL, 4=BR)
                // We can infer this from the original setup logic or just check quadrants
                // But simpler is to just re-calculate based on ID since we know the ID mapping

                if (g.id === 1) { newX = padding; newY = padding; }
                else if (g.id === 2) { newX = width - goalSize - padding; newY = padding; }
                else if (g.id === 3) { newX = padding; newY = height - goalSize - padding; }
                else if (g.id === 4) { newX = width - goalSize - padding; newY = height - goalSize - padding; }

                return {
                    ...g,
                    x: newX,
                    y: newY,
                    width: goalSize,
                    height: goalSize
                };
            });

            goalsRef.current = updatedGoals;
            setGoals(updatedGoals);
        };

        window.addEventListener('resize', handleResize);

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    const handleStart = (x: number, y: number) => {
        const b = ballRef.current;
        const dx = x - b.x;
        const dy = y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < b.radius * 1.5) { // Allow grabbing slightly outside
            isDraggingRef.current = true;
            b.vx = 0;
            b.vy = 0;
            lastPosRef.current = { x, y };
        }
    };

    const handleMove = (x: number, y: number) => {
        if (!isDraggingRef.current || !lastPosRef.current) return;

        const b = ballRef.current;

        // Move ball to new position
        b.x = x;
        b.y = y;

        // Calculate velocity for throw
        // Simple difference between frames (or events)
        // We might want to smooth this or use time delta, but simple diff works for "fling"
        const vx = x - lastPosRef.current.x;
        const vy = y - lastPosRef.current.y;

        dragVelocityRef.current = { x: vx, y: vy };
        lastPosRef.current = { x, y };
    };

    const handleEnd = () => {
        if (isDraggingRef.current) {
            isDraggingRef.current = false;
            const b = ballRef.current;

            // Apply throw velocity
            // Multiply by a factor to make it feel powerful
            const throwFactor = 1.5;
            b.vx = dragVelocityRef.current.x * throwFactor;
            b.vy = dragVelocityRef.current.y * throwFactor;

            playThrowSound();
            lastPosRef.current = null;
        }
    };

    return (
        <div className="relative w-full h-screen bg-green-600 overflow-hidden">

            {/* Info Modal */}
            {showInfo && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 z-[60] backdrop-blur-sm" onClick={() => setShowInfo(false)}>
                    <div className="bg-white p-8 rounded-3xl shadow-2xl max-w-md text-center mx-4 animate-in fade-in zoom-in duration-200" onClick={e => e.stopPropagation()}>
                        <p className="text-xl text-gray-800 font-medium leading-relaxed">

                            <span className={`text-sm text-gray-500 mt-4 block transition-opacity duration-1000 ${fadeCredits ? 'opacity-0' : 'opacity-100'}`}>
                                Celebrate Financial Literacy!
                                <br />
                                Designed by Devin Acar 2025</span>
                        </p>
                    </div>
                </div>
            )}

            {goals.map(goal => (
                <GoalPost key={goal.id} {...goal} />
            ))}

            <div className="absolute top-10 left-1/2 transform -translate-x-1/2 text-center pointer-events-none z-10 w-3/4">
                <h1 className="text-4xl font-bold text-white mb-1 drop-shadow-md">Score: {score}</h1>
                <h2 className="text-2xl font-bold text-yellow-300 mb-1 drop-shadow-md">{concept}</h2>
                <h3 className="text-xl font-semibold text-white mb-4 drop-shadow-md">Level: {difficulty}</h3>
                {showSuccess && (
                    <h2 className="text-12xl font-extrabold text-yellow-300 drop-shadow-md animate-pulse mt-2">
                        Good Job!
                    </h2>
                )}
                {notification && <p className="text-xl text-white bg-green-600/80 px-6 py-2 rounded-full backdrop-blur-sm animate-bounce">{notification}</p>}
                {message !== 'Loading...' && message !== '' && !concept && <p className="text-xl text-white">{message}</p>}
            </div>

            {isGameOver && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                    <div className="text-center text-white p-10 bg-green-600 rounded-3xl shadow-2xl border-4 border-white">
                        <h1 className="text-6xl font-bold mb-4">Topic Mastered!</h1>
                        <p className="text-2xl mb-8">You have answered all questions correctly.</p>
                        <p className="text-4xl font-bold">Final Score: {score}</p>
                        <button
                            onClick={() => window.location.reload()}
                            className="mt-8 px-8 py-4 bg-white text-green-600 font-bold text-xl rounded-full hover:bg-gray-100 transition-colors"
                        >
                            Play Again
                        </button>
                    </div>
                </div>
            )}

            {questionText && !isGameOver && (
                <div className="absolute top-[28%] left-1/2 transform -translate-x-1/2 text-center pointer-events-none z-0 w-3/4 max-w-2xl">
                    <div className="bg-white/80 p-6 rounded-2xl shadow-2xl text-black backdrop-blur-sm">
                        <h2 className="text-2xl md:text-3xl font-bold leading-tight">{questionText}</h2>
                    </div>
                </div>
            )}

            <canvas
                ref={canvasRef}
                className="absolute top-0 left-0 w-full h-full touch-none cursor-crosshair"
                onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
                onMouseMove={(e) => handleMove(e.clientX, e.clientY)}
                onMouseUp={handleEnd}
                onMouseLeave={handleEnd}
                onTouchStart={(e) => handleStart(e.touches[0].clientX, e.touches[0].clientY)}
                onTouchMove={(e) => handleMove(e.touches[0].clientX, e.touches[0].clientY)}
                onTouchEnd={handleEnd}
            />

            {/* Home / Reset Button */}
            <button
                onClick={() => window.location.reload()}
                className="absolute top-4 right-24 p-3 bg-black/40 hover:bg-black/60 rounded-full text-white transition-colors z-[9999] backdrop-blur-sm shadow-lg border border-white/30"
                aria-label="Home - Reset Game"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
                    <polyline points="9 22 9 12 15 12 15 22"></polyline>
                </svg>
            </button>

            {/* Info Button */}
            <button
                onClick={() => setShowInfo(true)}
                className="absolute bottom-4 left-4 p-3 bg-black/40 hover:bg-black/60 rounded-full text-white transition-colors z-[9999] backdrop-blur-sm shadow-lg border border-white/30"
                aria-label="Info"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                </svg>
            </button>
        </div>
    );
};

export default GameCanvas;
