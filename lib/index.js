"use strict";

// Dependencies
const gitSource = require("git-source")
    , packageJson = require("package-json")
    , ul = require("ul")
    , fs = require("fs")
    , Gry = require("gry")
    , tmp = require("tmp")
    , oArgv = require("oargv")
    , rJson = require("r-json")
    , mkdirp = require("mkdirp")
    , oneByOne = require("one-by-one")
    , sameTime = require("same-time")
    , ExecLimiter = require("exec-limiter")
    , deffy = require("deffy")
    , path = require("path")
    , isSemver = require("is-semver")
    , iterateObject = require("iterate-object")
    ;

// Constants
const DEFAULT_PACK = {
    repository: {}
  , scripts: {}
  , dependencies: {}
};

// Create the exec limiter
const el = new ExecLimiter(deffy(+process.env.GPM_PROCESS_COUT_LIMIT, 100));

class Gpm {
    /**
     * Gpm
     * Creates a new `Gpm` instance.
     *
     * @name Gpm
     * @function
     * @param {String|Object} packageObj The git url, the npm package name or a package.json-like object.
     * @param {Object} options An object containing the following fields:
     *
     *  - `url_type` (String): A value interpreted by `git-url-parse` (default: `"ssh"`).
     *  - `dest` (String): The destination path (defaults to `process.cwd()`).
     *  - `nm_dest` (String): The node module folder name (defaults to 'node_modules').
     *  - `auto` (Boolean): If `true`, a new directory will be created in the destination directory (default: `true`).
     *  - `is_dev` (Boolean): If `true`, the dev dependencies will be installed as well (default: `false`).
     *  - `depth` (Number): The dependency tree depth (the other dependencies being installed via `npm`). Default is `Infinity`.
     *  - `version` (String): The dependency version.
     *  - `filter` (Function|RegExp|String): If provided, only the dependencies matching it are
     *    cloned (and their dependencies processed recursively); the others are skipped. A function
     *    is called with the dependency name and version and should return a boolean. A RegExp (or
     *    a string, converted into a RegExp) is tested against the dependency name.
     *  - `flatten` (Boolean): If `true`, all the git repositories are cloned in the destination
     *    directory (instead of nested `node_modules` directories) and the dependencies are linked
     *    (symlinks) in the `node_modules` directory of each repository (default: `false`).
     *
     * @return {Gpm} The `Gpm` instance.
     */
    constructor (packageObj, options) {

        options = ul.merge(options, {
            url_type: "ssh"
          , dest: process.cwd()
          , nm_dest: 'node_modules'
          , auto: true
          , is_dev: process.env.NODE_ENV === 'production' ? false : true
          , depth: Infinity
          , filter: null
          , flatten: false
        });

        this.package = packageObj;
        this.path = options.dest;
        this.nm_dest = options.nm_dest;
        this.auto = options.auto;
        this.url_type = options.url_type;
        this.is_dev = options.is_dev;
        this.depth = options.depth;
        this.version = options.version;
        this.filter = Gpm.createFilter(options.filter);
        this.flatten = options.flatten;
        this.flat_dest = options.flat_dest || this.path;
        this.link_dest = options.link_dest;
        this._installed = options._installed || {};
    }

    /**
     * createFilter
     * Creates a filter function from the `filter` option.
     *
     * @name createFilter
     * @function
     * @param {Function|RegExp|String} filter The filter (see the `filter` option).
     * @return {Function} A function getting the dependency name and version and returning a boolean.
     */
    static createFilter (filter) {
        if (typeof filter === "function") {
            return filter;
        }
        if (typeof filter === "string") {
            filter = new RegExp(filter);
        }
        if (filter instanceof RegExp) {
            return name => filter.test(name);
        }
        return () => true;
    }

    /**
     * link
     * Creates a symlink to the repository in the `link_dest` directory (used by the `flatten` option).
     *
     * @name link
     * @function
     * @param {Function} callback The callback function.
     * @param {Function} progress The progress function.
     */
    link (callback, progress) {
        if (!this.link_dest) {
            return callback();
        }

        let linkPath = path.join(this.link_dest, this.pack.name);
        if (path.resolve(linkPath) === path.resolve(this.repoPath)) {
            return callback();
        }

        mkdirp(path.dirname(linkPath), err => {
            if (err) { return callback(err); }
            fs.lstat(linkPath, (err, stat) => {
                if (stat && !stat.isSymbolicLink()) {
                    progress(`Skipping linking ${this.pack.name}: ${linkPath} already exists`);
                    return callback();
                }
                let create = () => {
                    progress(`Linking ${linkPath} -> ${this.repoPath}`);
                    fs.symlink(path.relative(path.dirname(linkPath), this.repoPath), linkPath, "junction", callback);
                };
                if (stat) {
                    return fs.unlink(linkPath, err => err ? callback(err) : create());
                }
                create();
            });
        });
    }

    /**
     * getPack
     * Gets the module `package.json` object.
     *
     * @name getPack
     * @function
     * @param {Function} callback The callback function.
     */
    getPack (callback) {
        let parsed = this.url_parsed;

        if (!this.is_git) {
            packageJson(this.input, "latest").then(res => {
                this.pack = ul.merge(res, DEFAULT_PACK);
                callback(null, res);
            }).catch(callback);
        } else {
            let repo = new Gry(tmp.dirSync().name);
            repo.exec(oArgv({
                _: [this.input, "."]
              , depth: "1"
            }, "clone", true), (err) => {
                if (err) { return callback(err); }
                rJson(repo.cwd + "/package.json", (err, pack) => {
                    if (err) { return callback(err); }
                    this.pack = ul.merge(pack, DEFAULT_PACK);
                    callback(null, pack);
                });
            });
        }
    }

    /**
     * getGitUrl
     * Gets the git url of the package.
     *
     * @name getGitUrl
     * @function
     * @param {Function} callback The callback function.
     */
    getGitUrl (callback) {
        let err = null
          , url = null
          ;

        if (this.is_git) {
            return callback(null, this.input);
        }

        if (this.pack) {

            if (typeof this.pack.repository.url !== "string") {
                err = Error("The package does not contain any repository url.");
            }

            if (!err) {
                let parsedUrl = gitSource(this.pack.repository.url)
                url = parsedUrl.toString(this.url_type)
            }

            return callback(err, url);
        }

        this.getPack((err, pack) => {
            if (err) { return callback(err); }
            this.getGitUrl(callback);
        });
    }

    /**
     * getPath
     * Gets the path to the repository.
     *
     * @name getPath
     * @function
     * @return {String} The path to the repository.
     */
    getPath () {
        return path.join(this.path, this.auto ? this.pack.name : "");
    }

    /**
     * runTask
     * Runs a script from `scripts` (`package.json`).
     *
     * @name runTask
     * @function
     * @param {String} task What npm task to run.
     * @param {Function} callback The callback function.
     */
    runTask (task, callback) {
        if (typeof this.pack.scripts[task] !== "string") {
            return callback();
        }
        el.add(oArgv({ _: [task] }, "npm run", true), { cwd: this.repoPath }, callback);
    }

    /**
     * exec
     * Executes a command in the repository.
     *
     * @name exec
     * @function
     * @param {String} command The command to execute.
     * @param {Function} callback The callback function.
     */
    exec (command, callback) {
        el.add(command, { cwd: this.repoPath }, callback);
    }

    /**
     * getDependencies
     * Returns the requested dependencies for installation
     *
     * @name getDependencies
     * @function
     * @param {Function} progress The progress function.
     * @return {Array} A list with the dependencies whose installation was required
     */
    getDependencies (progress) {
        progress = progress || (() => {});
        let dependencies = [];

        // A single dependency was requested
        if (typeof this.package === 'string') {
            dependencies = [{ name: this.package, version: this.version }];
        } else {
            let _deps = this.package.dependencies = deffy(this.package.dependencies, {})
              , _devDeps = this.package.devDependencies = deffy(this.package.devDependencies, {})
              , collect = deps => {
                    iterateObject(deps, (version, name) => dependencies.push({
                        name: name
                      , version: version
                    }));
                }
              ;

            collect(_deps);
            if (this.is_dev) {
                collect(_devDeps);
            }

            dependencies = dependencies.filter(c => {
                if (this.filter(c.name, c.version)) {
                    return true;
                }
                progress(`Skipping ${c.name} (filtered out)`);
                return false;
            });
        }

        dependencies.forEach(c => {
            if (!(c.is_semver = isSemver(c.version)) && c.version) {
                c.parsed = gitSource(c.version);
            }
        });

        return dependencies;
    }

    /**
     * install
     * Installs the input package(s).
     *
     * @name install
     * @function
     * @param {Function} callback The callback function.
     * @param {Function} progress The progress function.
     */
    install (callback, progress) {
        oneByOne(this.getDependencies(progress).map(depObj => {
            return next => {
                this.dep_obj = depObj;
                this.installCurrent(next, progress);
            };
        }), callback);
    }

    /**
     * installCurrent
     * Installs the current package dependencies.
     *
     * @name installCurrent
     * @function
     * @param {Function} callback The callback function.
     * @param {Function} progress The progress function.
     */
    installCurrent (callback, progress) {

        this.url_parsed = this.dep_obj.parsed || gitSource(this.dep_obj.name);

        if (this.url_parsed.protocol !== "file") {
            this.input = this.url_parsed.toString(this.url_type);
            this.is_git = true;
        } else {
            this.input = this.dep_obj.name;
            this.is_git = false;
        }

        progress("Installing " + this.input);
        oneByOne([
            this.getPack.bind(this)
          , cb => {
                this.repoPath = this.getPath();
                cb(null, this.repoPath);
            }
          , cb => this.link(cb, progress)
        ], err => {
            if (err) { return callback(err); }

            // When flattening, each repository is processed only once
            if (this.flatten) {
                let key = path.resolve(this.repoPath);
                if (this._installed[key]) {
                    return callback();
                }
                this._installed[key] = true;
            }

            this.installRepo(callback, progress);
        });
    }

    /**
     * installRepo
     * Clones the current package repository and installs its dependencies.
     *
     * @name installRepo
     * @function
     * @param {Function} callback The callback function.
     * @param {Function} progress The progress function.
     */
    installRepo (callback, progress) {
        oneByOne([
            cb => mkdirp(this.repoPath, cb)
          , this.getGitUrl.bind(this)
          , (cb, gitUrl) => {
                fs.stat(`${this.repoPath}/.git`, (err, stat) => {
                    if (stat && stat.isDirectory()) {
                        progress(`Skipping already installed ${this.input}`)
                        cb()
                    } else {
                        progress("Cloning " + gitUrl);
                        this.repo = new Gry(this.repoPath);
                        this.repo.exec(oArgv({
                            _: [gitUrl, "."]
                        }, "clone", true), cb);
                    }
                })
            }
          , this.runTask.bind(this, "preinstall")
          , cb => {
                // And here the recursive-magic is happening
                var dep = obj => {
                        return Object.keys(obj).filter(name => {
                            if (this.filter(name, obj[name])) {
                                return true;
                            }
                            progress(`Skipping ${name} (filtered out)`);
                            return false;
                        }).map(name => {
                            return cb => {
                                if (this.depth === 1) {
                                    return this.exec(oArgv({
                                        production: this.is_dev || undefined
                                      , _: "i"
                                    }, "npm", true), cb);
                                }

                                var nmPath = path.resolve(this.repoPath, this.nm_dest)
                                  , cDep = new Gpm(name, {
                                    dest: this.flatten ? this.flat_dest : nmPath
                                  , nm_dest: this.nm_dest
                                  , url_type: this.url_type
                                  , auto: this.auto
                                  , is_dev: this.is_dev
                                  , depth: this.depth - 1
                                  , version: obj[name]
                                  , filter: this.filter
                                  , flatten: this.flatten
                                  , flat_dest: this.flat_dest
                                  , link_dest: this.flatten ? nmPath : undefined
                                  , _installed: this._installed
                                });

                                cDep.install(cb, progress);
                            };
                        });
                    }
                  , deps = dep(this.pack.dependencies)
                  ;
                if (this.dev_install) {
                   deps = deps.concat(dep(this.pack.devDependencies));
                }

                if (!deps.length) {
                    return cb();
                }

                sameTime(deps, cb);

            }
          , this.runTask.bind(this, "install")
          , this.runTask.bind(this, "postinstall")
        ], callback);
    }
}

module.exports = Gpm;
