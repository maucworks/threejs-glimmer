# Contributing to Glimmer

Thank you for considering contributing to Glimmer! This document provides guidelines for contributing to the project.

## Code of Conduct

This project adheres to a code of conduct. By participating, you are expected to uphold this code. Please report unacceptable behavior to the project maintainers.

## How to Contribute

### Reporting Issues

Before creating an issue, please:

1. **Search existing issues** to avoid duplicates
2. **Use the issue template** if available
3. **Provide clear reproduction steps**
4. **Include browser and device information**
5. **Add relevant error messages or screenshots**

### Suggesting Features

Feature requests are welcome! Please:

1. **Check existing feature requests** first
2. **Describe the problem** you're trying to solve
3. **Provide use case examples**
4. **Consider if it fits the project's scope** (lightweight 3D viewer)

### Development Setup

1. **Fork the repository**
2. **Clone your fork:**
   ```bash
   git clone https://github.com/your-username/threejs-glimmer.git
   cd threejs-glimmer
   ```

3. **Install dependencies:**
   ```bash
   npm install
   ```

4. **Start development server:**
   ```bash
   npm run dev
   ```

5. **Run tests:**
   ```bash
   npm test
   ```

### Code Standards

#### Style Guidelines

- **Naming:** Use `snake_case` for functions/variables, `PascalCase` for classes/types
- **Constants:** Use `UPPER_SNAKE_CASE`
- **Files:** Use `snake_case.ts` naming
- **Formatting:** Use Prettier (2 spaces, no semicolons, single quotes)

#### TypeScript

- **Strict mode:** All code must pass `npx tsc --noEmit`
- **Type imports:** Use `import type { ... }` for types only
- **No `any`:** Avoid `any` type, use proper typing

#### Testing

- **Test coverage:** New features must include tests
- **Test naming:** Describe behavior, not implementation
- **Edge cases:** Include error handling and edge case tests

#### Three.js Integration

- **Resource management:** Always dispose of geometries, materials, textures
- **Performance:** Consider mobile devices and lower-end hardware
- **Compatibility:** Test across target browsers

### Pull Request Process

1. **Create feature branch:**
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** following code standards

3. **Add/update tests:**
   ```bash
   npm test
   ```

4. **Check types:**
   ```bash
   npx tsc --noEmit
   ```

5. **Update documentation** if needed

6. **Commit with clear messages:**
   ```bash
   git commit -m "Add feature: brief description"
   ```

7. **Push to your fork:**
   ```bash
   git push origin feature/your-feature-name
   ```

8. **Create Pull Request** with:
   - Clear description of changes
   - Link to related issues
   - Screenshots for UI changes
   - Breaking change notes if applicable

### Commit Message Guidelines

Use conventional commit format:

- `feat: add new feature`
- `fix: resolve bug in model loading`
- `docs: update README examples`
- `test: add model validation tests`
- `refactor: simplify settings management`
- `perf: optimize shadow rendering`

### Development Guidelines

#### Architecture

- **Modular design:** Keep components focused and reusable
- **Settings-driven:** Configuration should control behavior
- **Event-based:** Use events for component communication
- **Resource cleanup:** Always provide disposal methods

#### Performance

- **Bundle size:** Minimize dependencies and bundle impact
- **Runtime performance:** Profile on mobile devices
- **Memory usage:** Prevent memory leaks with proper cleanup
- **Loading performance:** Optimize asset loading

#### Browser Support

Test changes on:
- Chrome 80+
- Firefox 75+
- Safari 13+
- Edge 80+
- Mobile browsers (iOS Safari, Chrome Mobile)

### Project Structure

```
src/
├── components/        # Reusable 3D components
├── environment/       # Environment and lighting
├── model/            # Model loading and management
├── settings/         # Configuration system
├── shaders/          # Custom GLSL shaders
├── utils/            # Utilities and constants
├── viewer/           # Core viewer implementation
└── __tests__/        # Test files
```

### Release Process

1. **Version bump:** Follow semantic versioning
   - **Major:** Breaking changes
   - **Minor:** New features (backward compatible)
   - **Patch:** Bug fixes

2. **Update CHANGELOG.md**

3. **Test release:**
   ```bash
   npm run build
   npm pack
   ```

4. **Tag release:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

## Questions?

- **Documentation:** Check the README and code comments
- **Issues:** Search existing issues or create a new one
- **Discussions:** Use GitHub Discussions for general questions

Thank you for contributing to Glimmer! 🌟