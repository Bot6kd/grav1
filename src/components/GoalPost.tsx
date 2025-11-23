import React from 'react';

interface GoalPostProps {
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  text?: string;
}

const GoalPost: React.FC<GoalPostProps> = ({ color, x, y, width, height, label, text }) => {
  return (
    <div
      className="absolute flex items-center justify-center border-4 border-white rounded-lg shadow-lg p-2 text-center overflow-hidden"
      style={{
        backgroundColor: color,
        left: x,
        top: y,
        width: width,
        height: height,
      }}
    >
      {label && <span className="text-black font-bold text-xl absolute top-0 left-0">{label}</span>}
      {text && <span className="text-black font-bold text-sm md:text-base leading-tight select-none">{text}</span>}
    </div>
  );
};

export default GoalPost;
