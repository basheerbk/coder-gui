import {useEffect, useRef} from 'react';

import {takeIdea} from '../../lib/home-idea';
import {useStudio} from '../context/StudioContext.jsx';
import buildFromWords from '../domain/wish/byWords';
import {aboutParts} from '../components/wish/useWish';

/** Someone tried an idea on the home page and clicked "Open it in Studio": open that project, once. */
const useHomeIdea = () => {
    const {user, loadTemplate, openBuilt} = useStudio();
    const done = useRef(false);
    useEffect(() => {
        if (done.current) {
            return;
        }
        done.current = true;
        const idea = takeIdea();
        if (idea && idea.template) {
            loadTemplate(idea.template);
        } else if (idea && idea.wish) {
            const project = buildFromWords(idea.wish);
            if (project) {
                openBuilt(project, {
                    wish: {say: project.say, lines: aboutParts(project.connections, null, user && user.email)}
                });
            }
        }
    }, [user, loadTemplate, openBuilt]);
};

export default useHomeIdea;
