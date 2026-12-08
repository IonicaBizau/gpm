## Documentation

You can see below the API reference of this module.

### `Gpm(packageObj, options)` <sup><small><kbd>function</kbd></small></sup>

Creates a new `Gpm` instance.

#### Params
- **String|Object** `packageObj`: The git url, the npm package name or a package.json-like object.
- **Object** `options`: An object containing the following fields:

 - `url_type` (String): A value interpreted by `git-url-parse` (default: `"ssh"`).
 - `dest` (String): The destination path (defaults to `process.cwd()`).
 - `nm_dest` (String): The node module folder name (defaults to 'node_modules').
 - `auto` (Boolean): If `true`, a new directory will be created in the destination directory (default: `true`).
 - `is_dev` (Boolean): If `true`, the dev dependencies will be installed as well (default: `false`).
 - `depth` (Number): The dependency tree depth (the other dependencies being installed via `npm`). Default is `Infinity`.
 - `version` (String): The dependency version.
 - `filter` (Function|RegExp|String): If provided, only the dependencies matching it are cloned (and their dependencies processed recursively); the others are skipped. A function is called with the dependency name and version and should return a boolean. A RegExp (or a string, converted into a RegExp) is tested against the dependency name.
 - `flatten` (Boolean): If `true`, all the git repositories are cloned in the destination directory (instead of nested `node_modules` directories) and the dependencies are linked (symlinks) in the `node_modules` directory of each repository (default: `false`).

#### Return
- **Gpm** The `Gpm` instance.

### `createFilter(filter)` <sup><small><kbd>function</kbd></small></sup>

Creates a filter function from the `filter` option.

#### Params
- **Function|RegExp|String** `filter`: The filter (see the `filter` option).

#### Return
- **Function** A function getting the dependency name and version and returning a boolean.

### `link(callback, progress)` <sup><small><kbd>function</kbd></small></sup>

Creates a symlink to the repository in the `link_dest` directory (used by the `flatten` option).

#### Params
- **Function** `callback`: The callback function.
- **Function** `progress`: The progress function.

### `getPack(callback)` <sup><small><kbd>function</kbd></small></sup>

Gets the module `package.json` object.

#### Params
- **Function** `callback`: The callback function.

### `getGitUrl(callback)` <sup><small><kbd>function</kbd></small></sup>

Gets the git url of the package.

#### Params
- **Function** `callback`: The callback function.

### `getPath()` <sup><small><kbd>function</kbd></small></sup>

Gets the path to the repository.

#### Return
- **String** The path to the repository.

### `runTask(task, callback)` <sup><small><kbd>function</kbd></small></sup>

Runs a script from `scripts` (`package.json`).

#### Params
- **String** `task`: What npm task to run.
- **Function** `callback`: The callback function.

### `exec(command, callback)` <sup><small><kbd>function</kbd></small></sup>

Executes a command in the repository.

#### Params
- **String** `command`: The command to execute.
- **Function** `callback`: The callback function.

### `getDependencies(progress)` <sup><small><kbd>function</kbd></small></sup>

Returns the requested dependencies for installation

#### Params
- **Function** `progress`: The progress function.

#### Return
- **Array** A list with the dependencies whose installation was required

### `install(callback, progress)` <sup><small><kbd>function</kbd></small></sup>

Installs the input package(s).

#### Params
- **Function** `callback`: The callback function.
- **Function** `progress`: The progress function.

### `installCurrent(callback, progress)` <sup><small><kbd>function</kbd></small></sup>

Installs the current package dependencies.

#### Params
- **Function** `callback`: The callback function.
- **Function** `progress`: The progress function.

### `installRepo(callback, progress)` <sup><small><kbd>function</kbd></small></sup>

Clones the current package repository and installs its dependencies.

#### Params
- **Function** `callback`: The callback function.
- **Function** `progress`: The progress function.

