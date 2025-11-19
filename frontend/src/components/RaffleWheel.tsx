import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Text, Cylinder, Box, RoundedBox, PerspectiveCamera, Environment, Float, Stars, ContactShadows } from "@react-three/drei";
import * as THREE from "three";

// Colors extracted from the reference image
const COLORS = {
    GOLD: "#E6B89C", // Rose Gold / Bronze
    DARK_GOLD: "#B88A70",
    PINK: "#D65D7A", // Metallic Pink
    SCREEN_BG: "#2A1F2D",
    REEL_WHITE: "#FFFFFF",
    REEL_TEXT: "#333333",
    BUTTON_GLOW: "#FF0055"
};

function Reel({ position, spinning, speedOffset = 0 }: { position: [number, number, number], spinning: boolean, speedOffset?: number }) {
    const ref = useRef<THREE.Group>(null);

    useFrame((_, delta) => {
        if (ref.current) {
            if (spinning) {
                // Spin fast on X axis
                ref.current.rotation.x += delta * (10 + speedOffset);
            } else {
                // Snap to nearest segment or slow drift
                const targetRotation = Math.round(ref.current.rotation.x / (Math.PI / 4)) * (Math.PI / 4);
                ref.current.rotation.x += (targetRotation - ref.current.rotation.x) * delta * 5;
            }
        }
    });

    const segments = 8;

    return (
        <group ref={ref} position={position}>
            <Cylinder args={[0.8, 0.8, 0.8, 32]} rotation={[0, 0, Math.PI / 2]}>
                <meshStandardMaterial color={COLORS.REEL_WHITE} metalness={0.3} roughness={0.2} />
            </Cylinder>
            {/* Symbols on the reel */}
            {Array.from({ length: segments }).map((_, i) => (
                <group key={i} rotation={[i * (Math.PI * 2) / segments, 0, 0]}>
                    <Text
                        position={[0, 0.82, 0]}
                        rotation={[-Math.PI / 2, 0, 0]} // Face outward
                        fontSize={0.4}
                        color={COLORS.REEL_TEXT}
                        anchorX="center"
                        anchorY="middle"
                    >
                        {i % 2 === 0 ? "7" : "★"}
                    </Text>
                </group>
            ))}
        </group>
    );
}

function SlotMachine({ spinning }: { spinning: boolean }) {
    return (
        <group position={[0, -1, 0]}>
            {/* --- BASE --- */}
            <RoundedBox args={[4, 1, 3]} radius={0.1} smoothness={4} position={[0, 0, 0]}>
                <meshStandardMaterial color={COLORS.GOLD} metalness={0.8} roughness={0.2} />
            </RoundedBox>

            {/* Front Panel (Sloped) */}
            <group position={[0, 0.6, 1]} rotation={[Math.PI / 6, 0, 0]}>
                <RoundedBox args={[3.5, 0.2, 1.5]} radius={0.05} smoothness={4}>
                    <meshStandardMaterial color={COLORS.PINK} metalness={0.6} roughness={0.2} />
                </RoundedBox>
                {/* Button */}
                <group position={[0, 0.1, 0]}>
                    <Text position={[0, 0.05, 0.2]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.2} color="white">
                        PULSE RAFFLE
                    </Text>
                    <RoundedBox args={[2, 0.1, 0.6]} radius={0.05} smoothness={4} position={[0, 0, -0.2]}>
                        <meshStandardMaterial color="white" emissive={COLORS.BUTTON_GLOW} emissiveIntensity={spinning ? 2 : 0.5} toneMapped={false} />
                    </RoundedBox>
                </group>
            </group>

            {/* --- BODY --- */}
            <group position={[0, 2, -0.5]}>
                {/* Main Casing */}
                <RoundedBox args={[3.8, 3, 2]} radius={0.2} smoothness={4}>
                    <meshStandardMaterial color={COLORS.GOLD} metalness={0.8} roughness={0.2} />
                </RoundedBox>

                {/* Screen Frame */}
                <RoundedBox args={[3.2, 1.8, 0.2]} radius={0.1} smoothness={4} position={[0, 0, 1]}>
                    <meshStandardMaterial color={COLORS.PINK} metalness={0.7} roughness={0.2} />
                </RoundedBox>

                {/* Reels Window (Black background behind reels) */}
                <Box args={[2.8, 1.4, 0.1]} position={[0, 0, 1.05]}>
                    <meshStandardMaterial color="black" />
                </Box>

                {/* REELS */}
                <group position={[0, 0, 1.1]}>
                    <Reel position={[-0.9, 0, 0]} spinning={spinning} speedOffset={0} />
                    <Reel position={[0, 0, 0]} spinning={spinning} speedOffset={2} />
                    <Reel position={[0.9, 0, 0]} spinning={spinning} speedOffset={4} />
                </group>

                {/* Top Sign */}
                <RoundedBox args={[3, 0.6, 0.2]} radius={0.05} smoothness={4} position={[0, 1.8, 0]}>
                    <meshStandardMaterial color={COLORS.GOLD} metalness={0.9} roughness={0.1} />
                </RoundedBox>
            </group>

            {/* --- LEVER (Right Side) --- */}
            <group position={[2, 1.5, -0.5]}>
                <Cylinder args={[0.1, 0.1, 0.5, 16]} rotation={[0, 0, Math.PI / 2]} position={[0.1, 0, 0]}>
                    <meshStandardMaterial color={COLORS.DARK_GOLD} />
                </Cylinder>
                <group position={[0.4, 0, 0]} rotation={[0, 0, spinning ? -Math.PI / 4 : 0]}>
                    {/* Arm */}
                    <Cylinder args={[0.05, 0.05, 1.5, 16]} position={[0, 0.5, 0]}>
                        <meshStandardMaterial color="silver" metalness={1} />
                    </Cylinder>
                    {/* Knob */}
                    <mesh position={[0, 1.3, 0]}>
                        <sphereGeometry args={[0.25, 32, 32]} />
                        <meshStandardMaterial color={COLORS.PINK} metalness={0.5} roughness={0.1} />
                    </mesh>
                </group>
            </group>

        </group>
    );
}

export default function RaffleWheel({ spinning = false }: { spinning?: boolean }) {
    return (
        <div className="w-full h-[500px] relative">
            <Canvas shadows dpr={[1, 2]}>
                <PerspectiveCamera makeDefault position={[0, 1, 8]} fov={45} />

                {/* Lighting Setup for Studio Look */}
                <ambientLight intensity={0.5} />
                <spotLight position={[10, 10, 10]} angle={0.3} penumbra={1} intensity={1} castShadow />
                <spotLight position={[-10, 10, 5]} angle={0.3} penumbra={1} intensity={0.5} color="#ffcccc" />
                <pointLight position={[0, 2, 3]} intensity={0.5} color="#ffeebb" />

                <Environment preset="city" />

                {/* Background Stars for Anime feel */}
                <Stars radius={100} depth={50} count={2000} factor={4} saturation={0} fade speed={1} />

                <Float speed={1} rotationIntensity={0.2} floatIntensity={0.2}>
                    <group rotation={[0, -Math.PI / 8, 0]}>
                        <SlotMachine spinning={spinning} />
                    </group>
                </Float>

                <ContactShadows position={[0, -2.5, 0]} opacity={0.4} scale={10} blur={2.5} far={4} />
            </Canvas>
        </div>
    );
}
