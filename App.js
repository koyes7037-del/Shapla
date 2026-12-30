import React, {useEffect, useState} from 'react';
import {SafeAreaView, View, Text, TextInput, TouchableOpacity, ScrollView, Alert, StatusBar} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const C = {green:'#16834A',dark:'#145C39',pale:'#EAF7EE',bg:'#F4FBF6',ink:'#173326',muted:'#718477',white:'#FFFFFF',line:'#DCEBE0',orange:'#F4A340'};
const modules = [
  ['🧾','ইনভয়েস','বিল তৈরি ও হিসাব'],['📦','পণ্য তালিকা','ক্রয়, বিক্রয় ও MRP'],['🏪','আউটলেট','দোকান ও বকেয়া'],['👥','কর্মচারী','আইডি ও দায়িত্ব'],['📊','রিপোর্ট','দৈনিক ও মাসিক হিসাব'],['💳','লেনদেন','জমা ও খরচ']
];
function Btn({title,onPress,outline=false}) { return <TouchableOpacity onPress={onPress} style={{backgroundColor:outline?C.white:C.green,borderColor:C.green,borderWidth:1,borderRadius:13,padding:14,alignItems:'center',marginTop:12}}><Text style={{color:outline?C.green:C.white,fontSize:16,fontWeight:'700'}}>{title}</Text></TouchableOpacity>; }
function Field({value,onChangeText,placeholder,secureTextEntry=false,keyboardType='default'}) { return <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#91A398" secureTextEntry={secureTextEntry} keyboardType={keyboardType} style={{backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:12,paddingHorizontal:14,paddingVertical:13,fontSize:15,color:C.ink,marginTop:10}}/>; }

export default function App(){
 const [ready,setReady]=useState(false),[admin,setAdmin]=useState(null),[user,setUser]=useState(null),[screen,setScreen]=useState('home');
 const [company,setCompany]=useState(''),[name,setName]=useState(''),[phone,setPhone]=useState(''),[pin,setPin]=useState('');
 const [loginPhone,setLoginPhone]=useState(''),[loginPin,setLoginPin]=useState('');
 useEffect(()=>{(async()=>{try{const raw=await AsyncStorage.getItem('shapla_admin');if(raw)setAdmin(JSON.parse(raw));}catch(e){}setReady(true);})();},[]);
 const createAdmin=async()=>{if(!company.trim()||!name.trim()||!phone.trim()||pin.length<4){Alert.alert('তথ্য অসম্পূর্ণ','সব ঘর পূরণ করুন। PIN কমপক্ষে ৪ অঙ্কের দিন।');return;}const a={company:company.trim(),name:name.trim(),phone:phone.trim(),pin};await AsyncStorage.setItem('shapla_admin',JSON.stringify(a));setAdmin(a);setUser({role:'admin',name:a.name});};
 const login=()=>{if(admin&&loginPhone===admin.phone&&loginPin===admin.pin){setUser({role:'admin',name:admin.name});setCompany(admin.company);}else Alert.alert('লগইন হয়নি','ফোন নম্বর বা PIN সঠিক নয়।');};
 const logout=()=>Alert.alert('লগআউট','আপনি কি লগআউট করতে চান?',[{text:'না',style:'cancel'},{text:'হ্যাঁ',onPress:()=>{setUser(null);setScreen('home');setLoginPin('');}}]);
 if(!ready)return <SafeAreaView style={{flex:1,backgroundColor:C.bg,justifyContent:'center',alignItems:'center'}}><Text style={{color:C.green,fontSize:20,fontWeight:'800'}}>শাপলা</Text></SafeAreaView>;
 const header=(title,back=true)=><View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:14}}>{back?<TouchableOpacity onPress={()=>setScreen('home')}><Text style={{fontSize:25,color:C.green}}>‹</Text></TouchableOpacity>:<View/>}<Text style={{fontSize:19,fontWeight:'800',color:C.ink}}>{title}</Text><TouchableOpacity onPress={()=>Alert.alert('শাপলা','প্রোফাইল ও সেটিংস শিগগিরই যুক্ত হবে।')}><Text style={{fontSize:23,color:C.green}}>⋮</Text></TouchableOpacity></View>;
 return <SafeAreaView style={{flex:1,backgroundColor:C.bg}}><StatusBar backgroundColor={C.bg} barStyle="dark-content"/><ScrollView contentContainerStyle={{paddingHorizontal:18,paddingBottom:30}}>
 {!user ? <View style={{paddingTop:34}}><View style={{alignItems:'center',marginBottom:26}}><Text style={{fontSize:48}}>🌸</Text><Text style={{fontSize:30,fontWeight:'900',color:C.dark}}>শাপলা</Text><Text style={{fontSize:14,color:C.muted,marginTop:5}}>সহজ ব্যবসা ব্যবস্থাপনা</Text></View>
 {!admin ? <View style={{backgroundColor:C.white,borderRadius:20,padding:18}}><Text style={{fontSize:20,fontWeight:'800',color:C.ink}}>প্রথমে অ্যাডমিন অ্যাকাউন্ট তৈরি করুন</Text><Text style={{color:C.muted,marginTop:5}}>প্রাথমিক সেটআপে শুধু অ্যাডমিন অ্যাকাউন্ট তৈরি হবে।</Text><Field value={company} onChangeText={setCompany} placeholder="কোম্পানির নাম"/><Field value={name} onChangeText={setName} placeholder="অ্যাডমিনের নাম"/><Field value={phone} onChangeText={setPhone} placeholder="মোবাইল নম্বর" keyboardType="phone-pad"/><Field value={pin} onChangeText={setPin} placeholder="৪ বা তার বেশি অঙ্কের PIN" secureTextEntry keyboardType="number-pad"/><Btn title="অ্যাডমিন অ্যাকাউন্ট তৈরি করুন" onPress={createAdmin}/></View>
 : <View style={{backgroundColor:C.white,borderRadius:20,padding:18}}><Text style={{fontSize:20,fontWeight:'800',color:C.ink}}>অ্যাডমিন লগইন</Text><Field value={loginPhone} onChangeText={setLoginPhone} placeholder="মোবাইল নম্বর" keyboardType="phone-pad"/><Field value={loginPin} onChangeText={setLoginPin} placeholder="PIN" secureTextEntry keyboardType="number-pad"/><Btn title="লগইন" onPress={login}/></View>}
 <Text style={{textAlign:'center',color:C.muted,fontSize:12,marginTop:20}}>শাপলা • ব্যবসা ব্যবস্থাপনা</Text></View>
 : <>{header(screen==='home'?'শাপলা ড্যাশবোর্ড':screen)}
 <View style={{backgroundColor:C.green,borderRadius:20,padding:18,marginTop:8}}><Text style={{color:'#DDF5E5',fontSize:13}}>স্বাগতম</Text><Text style={{color:C.white,fontSize:22,fontWeight:'900',marginTop:4}}>{user.name}</Text><Text style={{color:C.white,marginTop:5}}>{admin?.company||'শাপলা'}</Text></View>
 {screen==='home'?<><Text style={{fontSize:18,fontWeight:'800',color:C.ink,marginTop:22,marginBottom:12}}>কাজের বিভাগ</Text><View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'}}>{modules.map(([emoji,title,sub])=><TouchableOpacity key={title} onPress={()=>setScreen(title)} style={{width:'48%',backgroundColor:C.white,borderRadius:17,padding:15,marginBottom:12,borderWidth:1,borderColor:C.line,minHeight:125}}><Text style={{fontSize:27}}>{emoji}</Text><Text style={{fontSize:16,fontWeight:'800',color:C.ink,marginTop:8}}>{title}</Text><Text style={{fontSize:12,color:C.muted,marginTop:3}}>{sub}</Text></TouchableOpacity>)}</View></>:<View style={{backgroundColor:C.white,borderRadius:17,padding:18,marginTop:20}}><Text style={{fontSize:17,fontWeight:'800',color:C.ink}}>{screen}</Text><Text style={{color:C.muted,marginTop:8,lineHeight:22}}>এই বিভাগের পূর্ণ কার্যক্রম পরবর্তী ধাপে যুক্ত করা হবে।</Text><Btn title="ড্যাশবোর্ডে ফিরুন" onPress={()=>setScreen('home')} outline/></View>}
 <Btn title="লগআউট" onPress={logout} outline/>
 </>}
 </ScrollView></SafeAreaView>;
}
