import React, {useEffect, useRef} from 'react';

/** What the AI sees: the square in the middle, turned round like a mirror. */
const CameraPicture = ({K, stream, size}) => {
    const video = useRef(null);
    useEffect(() => {
        if (video.current) {
            video.current.srcObject = stream || null;
        }
    }, [stream]);
    return (
        <video
            ref={video}
            autoPlay
            muted
            playsInline
            aria-label="What your camera sees"
            style={{
                width: size,
                height: size,
                objectFit: 'cover',
                transform: 'scaleX(-1)',
                borderRadius: 14,
                background: K.offSoft,
                display: 'block'
            }}
        />
    );
};

export default CameraPicture;
