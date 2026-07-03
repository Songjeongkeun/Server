# 2026-07-02 서버 수업 정리

## 1. 오늘 배운 핵심 주제

오늘 폴더의 코드는 Node.js 기반 Express 서버에서 회원가입, 로그인, JWT 인증, MongoDB 연결, 환경변수 관리를 학습하기 위한 예제이다.

핵심 흐름은 다음과 같다.

1. Express 앱을 만든다.
2. `.env` 파일의 환경변수를 `dotenv`로 불러온다.
3. MongoDB에 연결한다.
4. `/auth` 라우터와 `/post` 라우터를 서버에 등록한다.
5. 회원가입 시 비밀번호를 bcrypt로 해싱한다.
6. 로그인 성공 시 JWT 토큰을 발급한다.
7. 인증이 필요한 요청은 미들웨어에서 토큰을 확인하도록 구성한다.

현재 프로젝트는 인증 기능을 중심으로 구현되어 있고, 게시글 라우터는 아직 구조만 잡힌 상태이다.

## 2. 프로젝트 전체 구조

```txt
Server/
├── app.mjs
├── config.mjs
├── db/
│   └── database.mjs
├── router/
│   ├── auth.mjs
│   └── posts.mjs
├── controller/
│   └── auth.mjs
├── data/
│   └── auth.mjs
├── middleware/
│   └── auth.mjs
├── memo.txt
├── package.json
└── .env
```

각 폴더의 역할은 다음과 같다.

| 위치 | 역할 |
| --- | --- |
| `app.mjs` | 서버의 시작점이다. Express 앱 생성, 미들웨어 등록, 라우터 등록, DB 연결, 서버 실행을 담당한다. |
| `config.mjs` | 환경변수를 읽고 서버 설정 객체로 정리한다. |
| `db/database.mjs` | MongoDB 연결과 컬렉션 접근 함수를 제공한다. |
| `router/` | URL 경로와 HTTP 메서드를 컨트롤러 함수에 연결한다. |
| `controller/` | 요청과 응답을 처리하는 실제 비즈니스 로직을 담는다. |
| `data/` | DB에 접근하는 함수들을 모아둔다. Repository 계층에 가깝다. |
| `middleware/` | 요청 처리 중간에 실행되는 공통 로직을 담는다. 인증 검사 등이 들어간다. |
| `memo.txt` | 환경변수와 dotenv에 대한 수업 메모가 들어 있다. |

## 3. Express 서버 실행 흐름

`app.mjs`는 서버의 진입점이다.

```js
const app = express()

app.use(express.json())
app.use("/auth", authRouter)
app.use("/post", postsRouter)
```

여기서 중요한 부분은 `app.use(express.json())`이다. 클라이언트가 JSON 형태로 보낸 요청 body를 JavaScript 객체로 변환해 주기 때문에, 컨트롤러에서 `req.body.userid`, `req.body.password`처럼 값을 꺼낼 수 있다.

라우터 등록은 다음처럼 동작한다.

| 등록 코드 | 실제 URL 예시 |
| --- | --- |
| `app.use("/auth", authRouter)` | `/auth/signup`, `/auth/login`, `/auth/me` |
| `app.use("/post", postsRouter)` | `/post/...` |

마지막에는 404 처리 미들웨어가 있다.

```js
app.use((req, res) => {
    res.sendStatus(404)
})
```

위에 등록된 라우터 중 어떤 경로와도 일치하지 않으면 404 응답을 보낸다.

서버는 DB 연결이 성공한 뒤에 실행된다.

```js
connectDB().then(() => {
    app.listen(config.host.port, () => {
        console.log("DB/웹 서버 실행 중...")
    })
}).catch(console.error)
```

이 구조의 장점은 DB 연결 실패 상태에서 서버만 먼저 열리는 문제를 줄일 수 있다는 것이다. 서버가 요청을 받기 전에 MongoDB 연결을 먼저 보장한다.

## 4. 환경변수와 dotenv

`memo.txt`의 핵심 내용은 환경변수와 `dotenv`이다.

환경변수는 코드 밖에서 프로그램 설정값을 주입하는 방식이다. 특히 다음 값들은 코드에 직접 적지 않는 것이 좋다.

- JWT 비밀키
- 데이터베이스 주소와 비밀번호
- 서버 포트
- API 키
- bcrypt salt rounds 같은 암호화 설정

`dotenv`는 `.env` 파일에 적어둔 값을 Node.js의 `process.env`로 불러오는 라이브러리이다.

```js
import dotenv from "dotenv"

dotenv.config()
```

`.env` 파일에 있는 값은 다음처럼 접근한다.

```js
process.env.JWT_SECRET
process.env.HOST_PORT
```

현재 프로젝트에서는 `config.mjs`가 환경변수를 한 번에 읽어서 `config` 객체로 내보낸다.

```js
export const config = {
    jwt: {
        secretKey: required("JWT_SECRET"),
        expiresInSec: parseInt(required("JWT_EXPIRES_SEC"))
    },
    bcrypt: {
        saltRounds: parseInt(required("BCRYPT_SALT_ROUNDS", 10))
    },
    host: {
        port: parseInt(required("HOST_PORT", 8080))
    },
    db: {
        host: required("DB_HOST")
    }
}
```

이렇게 하면 코드 곳곳에서 `process.env`를 직접 쓰지 않고 `config.jwt.secretKey`, `config.db.host`처럼 의미 있는 이름으로 사용할 수 있다.

## 5. required 함수의 의미

`config.mjs`에는 `required` 함수가 있다.

```js
function required(key, defaultValue=undefined){
    const value = process.env[key] || defaultValue
    if (value == null){
        throw new Error(`키 ${key}는 undefined`)
    }
    return value
}
```

이 함수의 목적은 필수 설정값이 빠져 있을 때 서버를 잘못 실행하지 않도록 바로 에러를 내는 것이다.

예를 들어 `JWT_SECRET`이 없으면 JWT 토큰을 안전하게 만들 수 없다. 이때 서버가 애매하게 실행되는 것보다 시작 단계에서 에러가 나는 편이 문제를 더 빨리 찾을 수 있다.

주의할 점은 `process.env[key] || defaultValue` 방식은 빈 문자열, `0`, `false` 같은 값을 default로 대체할 수 있다는 것이다. 환경변수에서는 대부분 문자열을 쓰기 때문에 큰 문제는 아니지만, 더 엄밀하게 하려면 null 병합 연산자 `??`를 사용할 수 있다.

```js
const value = process.env[key] ?? defaultValue
```

## 6. MongoDB 연결 구조

`db/database.mjs`는 MongoDB 연결을 담당한다.

```js
let db

export async function connectDB(){
    return MongoDB.MongoClient.connect(config.db.host).then((client) => {
        db = client.db("Xdb")
    })
}
```

여기서 `db` 변수는 모듈 전체에서 공유된다. 서버 시작 시 `connectDB()`가 실행되면 MongoDB 클라이언트를 만들고, `Xdb` 데이터베이스 객체를 `db`에 저장한다.

컬렉션 접근 함수는 다음과 같다.

```js
export function getUsers(){
    return db.collection("users")
}

export function getPosts(){
    return db.collection("posts")
}
```

이렇게 함수를 분리하면 다른 파일에서 MongoDB 연결 세부사항을 몰라도 된다. 예를 들어 사용자 관련 DB 작업은 `getUsers()`만 호출하면 된다.

## 7. 라우터의 역할

라우터는 URL과 컨트롤러를 연결하는 계층이다. `router/auth.mjs`에는 인증 관련 API가 모여 있다.

```js
router.post("/signup", authController.signup)
router.post("/login", authController.login)
router.get("/me", isAuth, authController.me)
```

각 API의 의미는 다음과 같다.

| API | 메서드 | 역할 |
| --- | --- | --- |
| `/auth/signup` | POST | 회원가입 |
| `/auth/login` | POST | 로그인 |
| `/auth/me` | GET | 로그인 유지 확인 |

`/auth/me`에는 `isAuth` 미들웨어가 먼저 들어간다.

```js
router.get("/me", isAuth, authController.me)
```

이 뜻은 클라이언트가 `/auth/me`에 요청을 보내면 다음 순서로 처리된다는 것이다.

1. `isAuth`가 먼저 실행된다.
2. 토큰이 유효한지 확인한다.
3. 유효하면 `next()`로 다음 함수에 넘긴다.
4. `authController.me`가 실행된다.

현재 `isAuth`는 아직 완성 전이라 Authorization 헤더를 출력한 뒤 바로 `next()`를 호출한다.

## 8. Controller 계층

`controller/auth.mjs`는 실제 요청 처리 흐름을 담당한다.

### 8.1 회원가입

회원가입 함수는 다음 순서로 동작한다.

1. 요청 body에서 `userid`, `password`, `name`, `email`을 꺼낸다.
2. 같은 `userid`를 가진 사용자가 이미 있는지 확인한다.
3. 중복 사용자가 있으면 409 Conflict를 응답한다.
4. 비밀번호를 bcrypt로 해싱한다.
5. 사용자 정보를 DB에 저장한다.
6. JWT 토큰을 만든다.
7. 토큰과 사용자 정보를 응답한다.

핵심 코드 흐름은 다음과 같다.

```js
const found = await authRepository.findByUserid(userid)
if (found) {
    return res.status(409).json({ message: `${userid}이 이미 있습니다.` })
}

const hashed = bcrypt.hashSync(password, config.bcrypt.saltRounds)

const user = await authRepository.createUser({
    userid, password: hashed, name, email
})

const token = await createJwtToken(user.id)
res.status(201).json({ token, user })
```

다만 현재 코드에는 중요한 수정 포인트가 있다. `createUser()`는 사용자 객체 전체가 아니라 `insertedId.toString()`만 반환한다. 즉 `user`는 객체가 아니라 문자열 id이다.

따라서 현재 코드의 `user.id`는 undefined가 될 가능성이 높다.

```js
const user = await authRepository.createUser(...)
const token = await createJwtToken(user.id)
```

이 부분은 다음처럼 수정하는 편이 자연스럽다.

```js
const userId = await authRepository.createUser({
    userid, password: hashed, name, email
})

const token = await createJwtToken(userId)
res.status(201).json({ token, userid, name, email })
```

또는 `createUser()`가 저장된 사용자 객체를 반환하도록 Repository 쪽을 바꿀 수도 있다.

추가로 현재 `signup` 함수에는 응답이 두 번 보내지는 코드가 있다.

```js
res.status(201).json({ token, user })

res.status(201).json({ user })
```

HTTP 응답은 한 요청에 한 번만 보내야 한다. 첫 번째 응답 후 두 번째 응답을 보내려고 하면 `Cannot set headers after they are sent` 같은 에러가 발생할 수 있다. 두 번째 응답 코드는 제거해야 한다.

### 8.2 로그인

로그인 함수는 다음 순서로 동작한다.

1. 요청 body에서 `userid`, `password`를 꺼낸다.
2. DB에서 해당 `userid`의 사용자를 찾는다.
3. 사용자가 없으면 401 Unauthorized를 응답한다.
4. bcrypt로 입력 비밀번호와 저장된 해시 비밀번호를 비교한다.
5. 비밀번호가 틀리면 401 Unauthorized를 응답한다.
6. 로그인 성공 시 JWT 토큰을 발급한다.
7. 토큰과 사용자 정보를 응답한다.

```js
const isValidPassword = await bcrypt.compare(password, user.password)
if(!isValidPassword){
    return res.status(401).json({ message: "아이디 또는 비밀번호 확인 "})
}

const token = await createJwtToken(user.id)
res.status(200).json({ token, user })
```

로그인 실패 시 “아이디가 틀림”과 “비밀번호가 틀림”을 구체적으로 나누지 않는 것은 보안상 더 좋다. 공격자가 어떤 아이디가 존재하는지 쉽게 알 수 없기 때문이다.

### 8.3 로그인 유지 확인

`me` 함수는 인증 미들웨어가 붙은 뒤 실행되는 컨트롤러이다.

```js
export async function me(req, res) {
    const user = await authRepository.findById(req.id)
    if(!user){
        return res.status(404).json({ message: "일차하는 사용자가 없음 "})
    }
    res.status(200).json({ token: req.token, userid: user.userid })
}
```

이 함수가 제대로 동작하려면 `isAuth` 미들웨어가 `req.id`와 `req.token`을 넣어줘야 한다. 현재 미들웨어는 아직 그 작업을 하지 않기 때문에 `/auth/me`는 완성 전 상태이다.

## 9. Repository 계층

`data/auth.mjs`는 사용자 데이터에 접근하는 함수들을 모아둔 파일이다.

```js
export async function findByUserid(userid) {
    return getUsers().find({ userid }).next().then(mapOptionalUser)
}
```

`find({ userid }).next()`는 조건에 맞는 첫 번째 문서를 가져온다. 가져온 MongoDB 문서는 `_id` 필드를 가지고 있는데, JavaScript에서 다루기 쉽게 `id` 문자열 필드를 추가한다.

```js
function mapOptionalUser(user) {
    return user ? { ...user, id: user._id.toString() } : user
}
```

`findById`는 문자열 id를 MongoDB의 ObjectId로 변환해서 찾는다.

```js
export async function findById(id){
    return getUsers().find({ _id: new ObjectId(id) }).next().then(mapOptionalUser)
}
```

MongoDB의 `_id`는 일반 문자열이 아니라 `ObjectId` 타입이다. 그래서 URL이나 JWT에서 받은 문자열 id를 그대로 비교하면 찾지 못할 수 있다. 반드시 `new ObjectId(id)`로 변환해야 한다.

## 10. bcrypt로 비밀번호 보호하기

비밀번호는 절대 원문 그대로 DB에 저장하면 안 된다. 현재 프로젝트에서는 `bcrypt`를 사용한다.

회원가입에서는 비밀번호를 해싱한다.

```js
const hashed = bcrypt.hashSync(password, config.bcrypt.saltRounds)
```

로그인에서는 입력한 비밀번호와 DB에 저장된 해시값을 비교한다.

```js
const isValidPassword = await bcrypt.compare(password, user.password)
```

해싱은 암호화와 다르다. 암호화는 복호화가 가능하지만, 해싱은 원래 값으로 되돌릴 수 없도록 설계된다. 로그인할 때도 DB의 해시를 원문으로 되돌리는 것이 아니라, 입력값을 같은 방식으로 검증해서 일치 여부만 확인한다.

`BCRYPT_SALT_ROUNDS`는 해싱을 얼마나 복잡하게 할지 정하는 값이다. 값이 높을수록 보안은 강해지지만 처리 속도는 느려진다.

## 11. JWT 인증 흐름

JWT는 로그인 성공 후 서버가 클라이언트에게 발급하는 토큰이다.

현재 토큰 생성 함수는 다음과 같다.

```js
async function createJwtToken(id) {
    return jwt.sign({ id }, config.jwt.secretKey, {
        expiresIn: config.jwt.expiresInSec
    })
}
```

토큰 안에는 `{ id }`가 payload로 들어간다. 서버는 나중에 이 토큰을 검증해서 “어떤 사용자의 요청인지” 확인할 수 있다.

일반적인 JWT 인증 흐름은 다음과 같다.

1. 사용자가 로그인한다.
2. 서버가 사용자 id를 담은 JWT를 발급한다.
3. 클라이언트가 토큰을 저장한다.
4. 인증이 필요한 API 요청 시 `Authorization` 헤더에 토큰을 넣어 보낸다.
5. 서버의 인증 미들웨어가 토큰을 검증한다.
6. 검증 성공 시 요청 객체에 사용자 정보를 담고 다음 로직으로 넘긴다.

Authorization 헤더는 보통 다음 형태를 사용한다.

```txt
Authorization: Bearer 토큰값
```

## 12. 인증 미들웨어의 역할

`middleware/auth.mjs`는 아직 완성 전이다.

```js
export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")
    console.log(authHeader)

    next()
}
```

완성된 인증 미들웨어는 보통 다음 일을 해야 한다.

1. `Authorization` 헤더가 있는지 확인한다.
2. 값이 `Bearer token` 형식인지 확인한다.
3. 토큰만 분리한다.
4. `jwt.verify()`로 토큰을 검증한다.
5. 검증에 실패하면 401을 응답한다.
6. 검증에 성공하면 `req.id`, `req.token` 같은 값을 넣는다.
7. `next()`를 호출해서 다음 컨트롤러로 넘긴다.

예상 형태는 다음과 비슷하다.

```js
export const isAuth = async (req, res, next) => {
    const authHeader = req.get("Authorization")

    if (!(authHeader && authHeader.startsWith("Bearer "))) {
        return res.status(401).json(AUTH_ERROR)
    }

    const token = authHeader.split(" ")[1]

    jwt.verify(token, config.jwt.secretKey, (error, decoded) => {
        if (error) {
            return res.status(401).json(AUTH_ERROR)
        }

        req.id = decoded.id
        req.token = token
        next()
    })
}
```

현재 파일에는 `jwt`만 import되어 있고 `config`는 import되어 있지 않다. 실제 검증을 구현하려면 `config`도 가져와야 한다.

## 13. 게시글 라우터

`router/posts.mjs`는 아직 주석만 있는 상태이다.

```js
// 전체 포스트 가져오기
// 글 번호에 대한 포스트 가져오기
// 포스트 쓰기
// 포스트 수정하기
// 포스트 삭제하기
```

앞으로 구현할 가능성이 높은 API는 다음과 같다.

| 기능 | 메서드 | 예상 경로 |
| --- | --- | --- |
| 전체 포스트 가져오기 | GET | `/post` |
| 특정 포스트 가져오기 | GET | `/post/:id` |
| 포스트 쓰기 | POST | `/post` |
| 포스트 수정하기 | PUT 또는 PATCH | `/post/:id` |
| 포스트 삭제하기 | DELETE | `/post/:id` |

글쓰기, 수정, 삭제는 로그인한 사용자만 가능해야 하므로 `isAuth` 미들웨어를 붙이는 것이 자연스럽다.

## 14. HTTP 상태 코드 정리

현재 코드에서 사용 중이거나 사용할 수 있는 상태 코드는 다음과 같다.

| 상태 코드 | 의미 | 사용 예시 |
| --- | --- | --- |
| 200 OK | 요청 성공 | 로그인 성공, 내 정보 조회 성공 |
| 201 Created | 생성 성공 | 회원가입 성공, 게시글 작성 성공 |
| 401 Unauthorized | 인증 실패 | 로그인 실패, 토큰 없음, 토큰 만료 |
| 404 Not Found | 리소스 없음 | 없는 사용자, 없는 게시글, 없는 라우트 |
| 409 Conflict | 충돌 | 이미 존재하는 userid |

상태 코드를 정확하게 쓰면 클라이언트가 응답을 해석하기 쉬워진다.

## 15. 현재 코드에서 꼭 기억할 수정 포인트

### 15.1 회원가입 응답이 두 번 전송됨

`controller/auth.mjs`의 `signup` 함수에서 `res.status(201).json(...)`이 두 번 호출된다.

```js
res.status(201).json({ token, user })

res.status(201).json({ user })
```

응답은 한 번만 보내야 한다. 두 번째 응답은 제거해야 한다.

### 15.2 createUser 반환값과 user.id 사용이 맞지 않음

`createUser()`는 현재 id 문자열만 반환한다.

```js
return getUsers().insertOne(user).then((result) => result.insertedId.toString())
```

그런데 컨트롤러에서는 객체처럼 사용하고 있다.

```js
const token = await createJwtToken(user.id)
```

둘 중 하나로 맞춰야 한다.

- `createUser()`가 id 문자열을 반환한다면 `createJwtToken(userId)`로 사용한다.
- `createUser()`가 사용자 객체를 반환하도록 바꾼다면 `user.id`를 사용할 수 있다.

### 15.3 인증 미들웨어가 아직 토큰을 검증하지 않음

현재 `isAuth`는 Authorization 헤더를 출력하고 바로 `next()`를 호출한다. 그래서 실제 인증 보호가 되지 않는다.

`jwt.verify()`를 사용해서 토큰 검증 로직을 완성해야 한다.

### 15.4 `me` 함수는 req.id가 있어야 동작함

`me` 함수는 `req.id`를 사용한다.

```js
const user = await authRepository.findById(req.id)
```

따라서 `isAuth` 미들웨어가 검증 성공 후 반드시 `req.id = decoded.id`를 넣어줘야 한다.

### 15.5 package.json의 type과 파일 확장자

현재 `package.json`에는 다음 설정이 있다.

```json
"type": "commonjs"
```

하지만 실제 파일은 `.mjs` 확장자를 쓰고 있다. `.mjs` 파일은 ESM 모듈로 동작하므로 현재 코드 실행 자체에는 큰 문제가 없을 수 있다. 다만 프로젝트 전체를 ESM 스타일로 통일하려면 `"type": "module"`을 쓰거나, 계속 `.mjs` 확장자를 일관되게 사용하는 것이 좋다.

## 16. 요청 흐름 한 번에 이해하기

### 회원가입 요청 흐름

```txt
Client
  -> POST /auth/signup
  -> app.mjs
  -> router/auth.mjs
  -> controller/auth.mjs signup()
  -> data/auth.mjs findByUserid()
  -> bcrypt.hashSync()
  -> data/auth.mjs createUser()
  -> jwt.sign()
  -> JSON 응답
```

### 로그인 요청 흐름

```txt
Client
  -> POST /auth/login
  -> router/auth.mjs
  -> controller/auth.mjs login()
  -> data/auth.mjs findByUserid()
  -> bcrypt.compare()
  -> jwt.sign()
  -> JSON 응답
```

### 로그인 유지 요청 흐름

```txt
Client
  -> GET /auth/me
  -> Authorization: Bearer token
  -> router/auth.mjs
  -> middleware/auth.mjs isAuth()
  -> jwt.verify()
  -> req.id 저장
  -> controller/auth.mjs me()
  -> data/auth.mjs findById()
  -> JSON 응답
```

## 17. 복습 질문

아래 질문에 답할 수 있으면 오늘 배운 내용을 꽤 잘 이해한 것이다.

1. `app.use(express.json())`는 왜 필요한가?
2. 환경변수를 `.env`에 따로 보관하는 이유는 무엇인가?
3. `dotenv.config()`는 어떤 역할을 하는가?
4. `config.mjs`에서 `required()` 함수를 만든 이유는 무엇인가?
5. MongoDB의 `_id`와 코드에서 쓰는 `id`는 어떤 차이가 있는가?
6. 회원가입 시 비밀번호를 원문으로 저장하면 왜 위험한가?
7. bcrypt의 `hash`와 `compare`는 각각 언제 사용하는가?
8. JWT 토큰에는 어떤 정보를 담고, 어떤 정보는 담지 않는 것이 좋은가?
9. `Authorization: Bearer token` 형식에서 `Bearer`는 어떤 역할을 하는가?
10. Express 미들웨어에서 `next()`를 호출하지 않으면 무슨 일이 생기는가?
11. `router.get("/me", isAuth, authController.me)`에서 실행 순서는 어떻게 되는가?
12. 한 요청에서 `res.json()`을 두 번 호출하면 왜 문제가 되는가?

## 18. 오늘 내용 기억용 요약

오늘 학습한 프로젝트는 Express + MongoDB + JWT + bcrypt 기반의 인증 서버 구조이다.

가장 중요한 개념은 “역할 분리”이다. `app.mjs`는 서버 조립, `router`는 경로 연결, `controller`는 요청 처리, `data`는 DB 접근, `middleware`는 인증 같은 공통 처리, `config`는 환경변수 관리를 맡는다.

인증 흐름에서는 회원가입 때 bcrypt로 비밀번호를 해싱하고, 로그인 때 bcrypt로 비밀번호를 검증한 뒤 JWT를 발급한다. 이후 로그인 유지나 보호된 API 요청에서는 클라이언트가 Authorization 헤더에 JWT를 담아 보내고, 서버는 인증 미들웨어에서 토큰을 검증해야 한다.

현재 코드에서 가장 먼저 고칠 부분은 세 가지이다.

1. `signup`에서 응답을 두 번 보내는 코드 제거
2. `createUser()` 반환값과 `createJwtToken(user.id)` 사용 방식 맞추기
3. `isAuth` 미들웨어에 JWT 검증 로직 완성

이 세 부분을 고치면 인증 서버의 기본 뼈대가 훨씬 안정적으로 동작한다.
