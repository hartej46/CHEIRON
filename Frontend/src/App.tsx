import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import {
    BrowserRouter,
    Navigate,
    Route,
    Routes,
    useNavigate,
} from "react-router-dom";
import "./App.css";
import {
    NicknameContext,
    useNickname,
} from "./context/NicknameContext";
import { ThemeProvider } from "./context/ThemeContext";
import { SketchSurface } from "./components/SketchPrimitives";
import { LandingPage } from "./pages/LandingPage";
import {
    clearSession,
    getSessionDetails,
    initPlayer,
    type GuestProfile,
} from "./service/service";
import { getNicknameError } from "./utils/nickname";

const VideoRoom = lazy(() =>
    import("./pages/VideoRoom").then((module) => ({ default: module.VideoRoom }))
);

function SessionCheckingCard({ copy = "checking your session..." }: { copy?: string }) {
    return (
        <main id="main-content" className="cheiron-landing cheiron-checking-state" tabIndex={-1}>
            <div className="landing-paper-dots" aria-hidden="true" />
            <SketchSurface
                as="section"
                shadow={4}
                radius={20}
                seed="session-checking-card"
                innerClassName="checking-card-inner"
                aria-busy="true"
            >
                <p className="checking-eyebrow">cheiron · video duels</p>
                <p className="checking-copy">{copy}</p>
            </SketchSurface>
        </main>
    );
}

function RoomRoute() {
    const { nickname, isCheckingSession } = useNickname();

    if (isCheckingSession) {
        return <SessionCheckingCard />;
    }

    return nickname ? (
        <Suspense fallback={<SessionCheckingCard copy="loading the arena..." />}>
            <VideoRoom />
        </Suspense>
    ) : (
        <Navigate to="/" replace />
    );
}

function LandingRoute({ onStart }: { onStart: (nickname: string) => void }) {
    return <LandingPage onStart={onStart} />;
}

function AppRoutes() {
    const navigate = useNavigate();
    const { setNickname } = useNickname();

    const handleStart = (startedNickname: string) => {
        setNickname(startedNickname);
        navigate("/room");
    };

    return (
        <>
            <a className="skip-link" href="#main-content">
                Skip to main content
            </a>
            <Routes>
                <Route path="/" element={<LandingRoute onStart={handleStart} />} />
                <Route path="/room" element={<RoomRoute />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </>
    );
}

function App() {
    const [nickname, setNickname] = useState("");
    const [userData, setUserData] = useState<GuestProfile | null>(null);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [isCheckingSession, setIsCheckingSession] = useState(true);

    const refreshSession = useCallback(async (): Promise<GuestProfile | null> => {
        try {
            const response = await getSessionDetails();
            if (response && response.profile) {
                setUserData(response.profile);
                setNickname(response.profile.nickname);
                setIsLoggedIn(true);
                return response.profile;
            } else {
                setUserData(null);
                setNickname("");
                setIsLoggedIn(false);
                return null;
            }
        } catch {
            setUserData(null);
            setNickname("");
            setIsLoggedIn(false);
            return null;
        } finally {
            setIsCheckingSession(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        getSessionDetails()
            .then((response) => {
                if (!isMounted) return;
                if (response?.profile) {
                    setUserData(response.profile);
                    setNickname(response.profile.nickname);
                    setIsLoggedIn(true);
                } else {
                    setUserData(null);
                    setNickname("");
                    setIsLoggedIn(false);
                }
            })
            .catch(() => {
                if (!isMounted) return;
                setUserData(null);
                setNickname("");
                setIsLoggedIn(false);
            })
            .finally(() => {
                if (isMounted) {
                    setIsCheckingSession(false);
                }
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const updateUsername = useCallback(async (newNickname: string) => {
        const trimmed = newNickname.trim();
        const nicknameError = getNicknameError(trimmed);
        if (nicknameError) {
            throw new Error(nicknameError);
        }
        const response = await initPlayer(trimmed);
        if (response && response.profile) {
            setUserData(response.profile);
            setNickname(response.profile.nickname);
            setIsLoggedIn(true);
        }
    }, []);

    const deleteUserId = useCallback(async () => {
        await clearSession();
        setUserData(null);
        setNickname("");
        setIsLoggedIn(false);
    }, []);

    const contextValue = useMemo(
        () => ({
            nickname,
            setNickname,
            userData,
            setUserData,
            isLoggedIn,
            isCheckingSession,
            updateUsername,
            deleteUserId,
            refreshSession,
        }),
        [
            nickname,
            userData,
            isLoggedIn,
            isCheckingSession,
            updateUsername,
            deleteUserId,
            refreshSession,
        ]
    );

    return (
        <MotionConfig reducedMotion="user">
            <ThemeProvider>
                <NicknameContext.Provider value={contextValue}>
                    <BrowserRouter>
                        <AppRoutes />
                    </BrowserRouter>
                </NicknameContext.Provider>
            </ThemeProvider>
        </MotionConfig>
    );
}

export default App;
