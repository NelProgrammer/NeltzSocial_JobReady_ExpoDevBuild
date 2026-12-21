export interface SkillItem {
    id: string;
    name: string;
    proficiency?: string;
    category?: string;
}

export interface ResumeSkills {
    Tech?: SkillItem[];
    Soft?: SkillItem[];
    Certifications?: SkillItem[];
    NonAcadCerts?: SkillItem[];
    SystemsUsed?: SkillItem[];
}

// Pure logic unit test suite for Skills data normalization & state transformations
describe('Skills Data Normalization Unit & Integration Logic Tests', () => {
    const getSkillItems = (skills: ResumeSkills, field: keyof ResumeSkills): SkillItem[] => {
        const raw: unknown = skills[field];
        if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object') as SkillItem[];
        if (typeof raw !== 'string') return [];
        return raw.split(/[\n,]+/).map((line: string) => line.replace(/^[-•*]\s*/, '').trim()).filter(Boolean).map((name: string, idx: number) => ({
            id: `sk_${String(field).toLowerCase()}_${idx}`,
            name,
            text: name,
            visible: true
        }));
    };

    test('normalizes multi-item array skills directly', () => {
        const skills: ResumeSkills = {
            Tech: [
                { id: 'sk_1', name: 'React Native', proficiency: 'Expert' },
                { id: 'sk_2', name: 'Python FastAPI', proficiency: 'Advanced' }
            ]
        };
        const items = getSkillItems(skills, 'Tech');
        expect(items.length).toBe(2);
        expect(items[0].name).toBe('React Native');
        expect(items[1].name).toBe('Python FastAPI');
    });

    test('a newline string becomes one skill object per line', () => {
        const skills = {
            Soft: '- Leadership\n- Team Management\n- Conflict Resolution'
        } as unknown as ResumeSkills;
        expect(getSkillItems(skills, 'Soft').map((item) => item.name)).toEqual([
            'Leadership',
            'Team Management',
            'Conflict Resolution'
        ]);
    });

    test('returns empty array when field is undefined or empty string', () => {
        const skills = { Tech: '' } as unknown as ResumeSkills;
        expect(getSkillItems(skills, 'Tech')).toEqual([]);
    });

    test('generates live summary string for Skill category items', () => {
        const getCategoryCsvSummary = (skills: ResumeSkills, field: keyof ResumeSkills) => {
            const items = getSkillItems(skills, field);
            const names = items.map(i => (i.name || '').trim()).filter(Boolean);
            if (names.length === 0) return 'No items added';
            const joined = names.join(', ');
            const summary = joined.length > 70 ? `${joined.substring(0, 67)}...` : joined;
            return summary;
        };

        const skills: ResumeSkills = {
            Tech: [
                { id: '1', name: 'TypeScript' },
                { id: '2', name: 'Python' },
                { id: '3', name: 'React Native' }
            ]
        };

        expect(getCategoryCsvSummary(skills, 'Tech')).toBe('TypeScript, Python, React Native');
        expect(getCategoryCsvSummary({}, 'Tech')).toBe('No items added');
    });
});
